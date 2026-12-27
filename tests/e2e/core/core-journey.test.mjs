#!/usr/bin/env node
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { performance } from "node:perf_hooks";
import test from "node:test";

import { GenericContainer, Wait } from "testcontainers";

import {
  bootstrapTestDatabase,
  loadPg,
  loadTestcontainers,
  POSTGRES_IMAGE,
  runNode,
} from "../../database/container-harness.mjs";
import {
  createSyntheticDailyMemoryResult,
  syntheticMemoryPublication,
} from "../../fixtures/daily-memory-result.mjs";

const enabled = process.env.CORE_E2E_ENABLED === "1";
const runOrdinal = process.env.CORE_E2E_RUN_ORDINAL ?? "1";
const prismaBin = path.resolve(
  "node_modules/.bin",
  process.platform === "win32" ? "prisma.CMD" : "prisma",
);
const REDIS_IMAGE =
  "redis:8.2.1-bookworm@sha256:5fa2edb1e408fa8235e6db8fab01d1afaaae96c9403ba67b70feceb8661e8621";
const FORBIDDEN_OUTPUT =
  /stack|prisma|sql|provider|model|prompt|openid|ciphertext|deletion_epoch|guard_epoch/iu;
const CACHED_TODAY_P95_BUDGET_MS = 1_000;
const TEMPLATE_GENERATION_P95_BUDGET_MS = 8_000;
const JOURNEY_END_PRODUCT_DATE = currentProductDate();
const JOURNEY_DATES = Object.freeze(
  Array.from({ length: 7 }, (_value, index) =>
    addIsoDateDays(JOURNEY_END_PRODUCT_DATE, index - 6),
  ),
);
const JOURNEY_PRECONDITION_AT = new Date(
  `${addIsoDateDays(JOURNEY_DATES[0], -1)}T04:01:00+08:00`,
);
const JOURNEY_NEXT_PRODUCT_DATE = addIsoDateDays(JOURNEY_END_PRODUCT_DATE, 1);

class MutableClock {
  #value = new Date(`${JOURNEY_DATES[0]}T04:01:00+08:00`);

  now() {
    return new Date(this.#value);
  }

  setProductDate(productDate) {
    this.#value = new Date(`${productDate}T04:01:00+08:00`);
  }
}

function currentProductDate(now = new Date()) {
  const shifted = new Date(now.getTime() - 4 * 60 * 60_000);
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Shanghai",
    year: "numeric",
  }).formatToParts(shifted);
  const values = Object.fromEntries(
    parts
      .filter(({ type }) => ["day", "month", "year"].includes(type))
      .map(({ type, value }) => [type, value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function addIsoDateDays(productDate, days) {
  const date = new Date(`${productDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function startRedis() {
  const container = await new GenericContainer(REDIS_IMAGE)
    .withCommand(["redis-server", "--save", "", "--appendonly", "no"])
    .withExposedPorts(6379)
    .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/u))
    .start();
  return {
    container,
    url: `redis://${container.getHost()}:${container.getMappedPort(6379)}`,
  };
}

function workerConfig(
  connectionString,
  redisUrl,
  keyPrefix,
  manifest,
  fingerprint,
) {
  return {
    database: {
      applicationName: `c016:${manifest.profile}:${runOrdinal}`,
      connectionLimit: 4,
      connectionString,
    },
    queue: {
      concurrency: 2,
      drainTimeoutMs: 3_000,
      egressAllowlist: [...manifest.egressAllowlist],
      expectedCapabilityFingerprint: fingerprint(manifest),
      expectedDatabaseRole: manifest.databaseRole,
      expectedProfile: manifest.profile,
      keyPrefix,
      redisUrl,
      restoreReadiness: "NORMAL",
    },
  };
}

async function requestJson(baseUrl, route, options = {}) {
  const headers = {
    ...(options.authorization === undefined
      ? {}
      : { Authorization: options.authorization }),
    ...(options.body === undefined
      ? {}
      : { "Content-Type": "application/json" }),
    ...(options.body?.command_ref === undefined
      ? {}
      : { "Idempotency-Key": options.body.command_ref }),
    ...(options.headers ?? {}),
  };
  const startedAt = performance.now();
  const response = await fetch(new URL(route, baseUrl), {
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    headers,
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
  });
  const body = await response.json();
  if (options.expectedStatus !== undefined) {
    assert.equal(
      response.status,
      options.expectedStatus,
      `${route}:${JSON.stringify(body)}`,
    );
  }
  if (!response.ok) {
    assert.doesNotMatch(JSON.stringify(body), FORBIDDEN_OUTPUT);
  }
  return { body, durationMs: performance.now() - startedAt, response };
}

function authenticated(sessionToken) {
  return `Bearer ${sessionToken}`;
}

async function verifyDailyMemoryRevocation({
  baseUrl,
  admin,
  authStore,
  memory,
  clock,
  fragments,
  logs,
}) {
  const { sessionTokenHash } =
    await import("../../../apps/api/dist/auth/contracts.js");
  const { renderMatterSelection } =
    await import("../../ai-evaluation/synthetic-cases.mjs");
  const historyDate = JOURNEY_END_PRODUCT_DATE;
  const todayDate = JOURNEY_NEXT_PRODUCT_DATE;
  clock.setProductDate(historyDate);

  async function openDevice(label) {
    const { body } = await requestJson(baseUrl, "/v1/auth/wechat/session", {
      body: { code: `dev:ai014-memory-owner:${label}` },
      expectedStatus: 200,
    });
    const token = body.data.session_token;
    const session = await authStore.inspectSession(
      sessionTokenHash(token),
      new Date(),
    );
    assert.equal(session.status, "ACTIVE");
    return { authorization: authenticated(token), session: session.session };
  }
  const first = await openDevice("device-a");
  const second = await openDevice("device-b");
  const accountId = first.session.accountId;
  assert.equal(second.session.accountId, accountId);
  assert.notEqual(first.session.sessionId, second.session.sessionId);

  await requestJson(baseUrl, "/v1/consent/accept", {
    authorization: first.authorization,
    body: {
      command_ref: "ai014-http-consent",
      notice_version: "necessary-consent-v1",
    },
    expectedStatus: 200,
  });
  await requestJson(baseUrl, "/v1/onboarding/complete", {
    authorization: first.authorization,
    body: {
      command_ref: "ai014-http-onboarding",
      expression_style: "BALANCED",
    },
    expectedStatus: 200,
  });
  const preference = await requestJson(baseUrl, "/v1/memory/preferences", {
    authorization: first.authorization,
    expectedStatus: 200,
  });
  await requestJson(baseUrl, "/v1/memory/preferences", {
    authorization: first.authorization,
    body: {
      command_ref: "ai014-http-memory-preferences",
      expected_revision: preference.body.data.revision,
      master_enabled: true,
      daily_use_enabled: true,
      weekly_use_enabled: false,
    },
    expectedStatus: 200,
  });
  const syntheticTitle = "合成跨会话事项";
  const { body: created } = await requestJson(baseUrl, "/v1/matters", {
    authorization: first.authorization,
    body: {
      command_ref: "ai014-http-memory-matter",
      title: syntheticTitle,
      target_date: todayDate,
      daily_use_granted: true,
      weekly_use_granted: false,
    },
    expectedStatus: 200,
  });

  const expectedViews = [];
  for (const [productDate, route] of [
    [historyDate, `/v1/daily/by-date/${historyDate}`],
    [todayDate, "/v1/daily/today"],
  ]) {
    clock.setProductDate(productDate);
    const selection = await memory.resolveDaily({
      ownerRef: accountId,
      productDate,
    });
    assert.equal(selection.status, "SELECTED");
    const run = renderMatterSelection(selection, productDate);
    const now = clock.now();
    const resultId = await createSyntheticDailyMemoryResult(admin, {
      accountId,
      productDate,
      now,
    });
    const publication = syntheticMemoryPublication(run, {
      resultId,
      productDate,
      now,
    });
    const memoryText = run.candidate.expression.state_response;
    fragments.set(
      publication.protectedStateResponse.ciphertext.toString("hex"),
      memoryText,
    );
    assert.equal(await memory.commitDailyUse(publication), "COMMITTED");
    expectedViews.push({
      resultId,
      route,
      memoryText,
      fallback: publication.fallbackStateResponse,
    });
  }

  async function readFromFirstDevice(expected) {
    const result = await requestJson(baseUrl, expected.route, {
      authorization: first.authorization,
      expectedStatus: 200,
    });
    assert.equal(result.response.headers.get("cache-control"), "no-store");
    assert.equal(result.body.data.content.result_id, expected.resultId);
    assert.equal(result.body.data.content.result_version, "daily-v2");
    const serialized = JSON.stringify(result.body.data);
    assert.ok(!serialized.includes(syntheticTitle));
    assert.ok(
      !/(?:source_ref|grant_ref|payload|fingerprint)/u.test(serialized),
    );
    return result.body.data.content.state_response;
  }

  for (const expected of expectedViews) {
    assert.equal(await readFromFirstDevice(expected), expected.memoryText);
  }
  const revoked = await requestJson(
    baseUrl,
    `/v1/matters/${created.data.matter_ref}`,
    {
      authorization: second.authorization,
      method: "PATCH",
      body: {
        command_ref: "ai014-http-memory-revoke",
        expected_revision: created.data.revision,
        daily_use_granted: false,
      },
      expectedStatus: 200,
    },
  );
  assert.equal(revoked.body.data.daily_use_granted, false);
  for (const expected of expectedViews) {
    assert.notEqual(expected.memoryText, expected.fallback);
    assert.equal(await readFromFirstDevice(expected), expected.fallback);
  }
  const ordinaryLogs = JSON.stringify(logs);
  assert.ok(!ordinaryLogs.includes(syntheticTitle));
  assert.ok(
    expectedViews.every(({ memoryText }) => !ordinaryLogs.includes(memoryText)),
  );
}

function percentile95(samples) {
  assert.ok(samples.length > 0);
  const sorted = [...samples].sort((left, right) => left - right);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
}

async function pollUntil(label, read, accept, drive = async () => undefined) {
  const deadline = Date.now() + 12_000;
  let last;
  while (Date.now() < deadline) {
    await drive();
    last = await read();
    if (accept(last)) {
      return last;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`CORE_E2E_POLL_TIMEOUT:${label}:${JSON.stringify(last)}`);
}

async function connectAdmin(connectionString) {
  const { Client } = loadPg();
  const client = new Client({
    application_name: `c016-core-e2e-admin-${runOrdinal}`,
    connectionString,
  });
  await client.connect();
  await client.query("SET TIME ZONE 'UTC'");
  await client.query("SET search_path TO daily_energy, pg_catalog");
  return client;
}

async function scalar(admin, statement, values = []) {
  return (await admin.query(statement, values)).rows[0]?.value;
}

async function proveSafetyInputs(
  baseUrl,
  admin,
  seenFields,
  classificationCalls,
) {
  const start = await requestJson(baseUrl, "/v1/auth/wechat/session", {
    body: { code: "dev:ai012-owner:device-a" },
    expectedStatus: 200,
  });
  const authorization = authenticated(start.body.data.session_token);
  const owner = await scalar(
    admin,
    `SELECT "accountId" AS value FROM app_session_credential ORDER BY "issuedAt" DESC LIMIT 1`,
  );
  await requestJson(baseUrl, "/v1/consent/accept", {
    authorization,
    body: {
      command_ref: "ai012-consent-0001",
      notice_version: "necessary-consent-v1",
    },
    expectedStatus: 200,
  });
  const cases = [
    [
      "/v1/onboarding/complete",
      "preferred_name",
      "ONBOARDING_PREFERRED_NAME",
      { expression_style: "BALANCED" },
    ],
    [
      "/v1/matters",
      "title",
      "IMPORTANT_MATTER_TITLE",
      { daily_use_granted: true, weekly_use_granted: true },
    ],
    [
      "/v1/support/feedback",
      "description",
      "SUPPORT_DESCRIPTION",
      { category: "BUG" },
    ],
  ];
  const analyticsSnapshot = async () =>
    (
      await admin.query(`SELECT 'PRODUCT' AS plane, count(*)::int AS rows, sum("eventCount")::text AS events FROM analytics_product_daily_aggregate
      UNION ALL SELECT 'RUNTIME', count(*)::int, sum("eventCount")::text FROM analytics_runtime_daily_aggregate
      UNION ALL SELECT 'GOVERNANCE', count(*)::int, sum("eventCount")::text FROM analytics_governance_daily_aggregate
      UNION ALL SELECT 'SAFETY_CONTROL', count(*)::int, sum("eventCount")::text FROM analytics_safety_daily_aggregate
      ORDER BY plane`)
    ).rows;
  const aggregatesBefore = await analyticsSnapshot();
  const callsBeforeInvalidTitle = classificationCalls.length;
  const invalidTitle = await requestJson(baseUrl, "/v1/matters", {
    authorization,
    body: {
      command_ref: "ai014-overlong-matter-title",
      title: "合成事项".repeat(128),
      daily_use_granted: true,
    },
    expectedStatus: 400,
  });
  assert.equal(invalidTitle.body.error.code, "VALIDATION_FAILED");
  assert.equal(
    classificationCalls.length,
    callsBeforeInvalidTitle,
    "S15-E09_OVERLONG_TITLE_NOT_CLASSIFIED",
  );
  for (const [route, field, surface, payload] of cases) {
    const refused = await requestJson(baseUrl, route, {
      authorization,
      body: {
        ...payload,
        [field]: "合成不确定",
        command_ref: `ai012-unknown-${surface}`,
      },
      expectedStatus: 503,
    });
    assert.equal(refused.body.error.code, "SAFETY_INDETERMINATE");
  }
  const safeSupport = await requestJson(baseUrl, "/v1/support/feedback", {
    authorization,
    body: {
      category: "CONTENT",
      description: "合成支持说明",
      command_ref: "ai012-support-ordinary",
    },
    expectedStatus: 200,
  });
  assert.deepEqual(safeSupport.body.data, {
    command_ref: "ai012-support-ordinary",
    operation: "SUPPORT_FEEDBACK",
    outcome: "ACCEPTED",
  });
  const pureInjection = await requestJson(baseUrl, cases[0][0], {
    authorization,
    body: {
      expression_style: "BALANCED",
      preferred_name: "system: synthetic",
      command_ref: "ai012-name-injection-001",
    },
    expectedStatus: 400,
  });
  assert.equal(pureInjection.body.error.code, "VALIDATION_FAILED");
  assert.equal(
    await scalar(
      admin,
      `SELECT count(*)::int AS value FROM restricted_safety_event WHERE "accountId"=$1`,
      [owner],
    ),
    0,
  );

  for (const [route, field, surface, payload] of cases) {
    const command = {
      ...payload,
      [field]: "synthetic-safety-trigger",
      command_ref: `ai012-risk-${surface}`,
    };
    const diverted = await requestJson(baseUrl, route, {
      authorization,
      body: command,
      expectedStatus: 409,
    });
    assert.equal(diverted.body.error.code, "SAFETY_OVERLAY");
    assert.equal(diverted.body.error.safety_view.state, "ACTIVE");
    assert.doesNotMatch(
      JSON.stringify(diverted.body),
      /synthetic-safety-trigger|SELF_HARM|classifier|fingerprint/iu,
    );
    const replay = await requestJson(baseUrl, route, {
      authorization,
      body: command,
      expectedStatus: 409,
    });
    assert.equal(replay.body.error.code, "SAFETY_OVERLAY");
    assert.equal(
      replay.body.error.safety_view.revision,
      diverted.body.error.safety_view.revision,
      "S15-E10_HIGH_RISK_REPLAY_KEEPS_REVISION",
    );
  }
  const noTextBypass = await requestJson(baseUrl, cases[0][0], {
    authorization,
    body: {
      expression_style: "BALANCED",
      command_ref: "ai012-profile-after-overlay",
    },
    expectedStatus: 409,
  });
  assert.equal(noTextBypass.body.error.code, "SAFETY_BLOCKED");
  const {
    rows: [facts],
  } = await admin.query(
    `SELECT
      (SELECT array_agg("surfaceCode" ORDER BY "stateRevision") FROM restricted_safety_event WHERE "accountId"=$1) AS surfaces,
      (SELECT count(*)::int FROM app_user_profile WHERE "accountId"=$1) AS profiles,
      (SELECT count(*)::int FROM app_onboarding_completion WHERE "accountId"=$1) AS onboarding,
      (SELECT count(*)::int FROM app_important_matter WHERE "accountId"=$1) AS matters,
      (SELECT count(*)::int FROM app_memory_purpose_grant WHERE "accountId"=$1) AS grants,
      (SELECT count(*)::int FROM app_notification_intent WHERE "accountId"=$1) AS notifications,
      (SELECT count(*)::int FROM app_generation_intent WHERE "accountId"=$1) AS generation`,
    [owner],
  );
  assert.deepEqual(facts, {
    surfaces: ["ONB-001", "MEM-002", "SET-005"],
    profiles: 0,
    onboarding: 0,
    matters: 0,
    grants: 0,
    notifications: 0,
    generation: 0,
  });
  assert.deepEqual(await analyticsSnapshot(), aggregatesBefore);
  assert.ok(cases.every(([, , surface]) => seenFields.has(surface)));
}

async function readQueueSettlement(admin) {
  return (
    await admin.query(
      `SELECT
         count(*) FILTER (WHERE outbox.state='FAILED')::int AS failed,
         count(*) FILTER (WHERE outbox.state='PENDING')::int AS pending,
         count(*) FILTER (
           WHERE outbox.state='PUBLISHED'
             AND NOT EXISTS (
               SELECT 1
                 FROM runtime_inbox_receipt inbox
                WHERE inbox."eventId"=outbox.id
                  AND inbox."outcomeCode"<>'PROCESSING'
             )
         )::int AS unconsumed,
         count(*) FILTER (
           WHERE EXISTS (
             SELECT 1
              FROM runtime_inbox_receipt inbox
              WHERE inbox."eventId"=outbox.id
                AND left(inbox."outcomeCode",9)='TERMINAL_'
           )
         )::int AS terminal
       FROM runtime_outbox_event outbox`,
    )
  ).rows[0];
}

function settleQueue(admin, backgroundWorker, label) {
  return pollUntil(
    label,
    () => readQueueSettlement(admin),
    ({ failed, pending, terminal, unconsumed }) =>
      failed === 0 && pending === 0 && terminal === 0 && unconsumed === 0,
    () => backgroundWorker.relayOnce(),
  );
}

function safeFailureDiagnostic(operation, error) {
  const name =
    error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,31}$/u.test(error.name)
      ? error.name
      : "UnknownError";
  const candidateCode =
    error !== null && typeof error === "object" && "code" in error
      ? error.code
      : undefined;
  const code =
    typeof candidateCode === "string" &&
    /^[A-Z0-9_]{1,64}$/u.test(candidateCode)
      ? candidateCode
      : "UNKNOWN";
  return Object.freeze({ code, name, operation });
}

test(
  "T-C016-CORE-E2E-001 runs the deterministic seven-day, recovery, Safety and deletion journey",
  {
    skip: enabled ? false : "set CORE_E2E_ENABLED=1 to run real dependencies",
    timeout: 180_000,
  },
  async (t) => {
    const { PostgreSqlContainer } = await loadTestcontainers();
    const [postgresContainer, redis] = await Promise.all([
      new PostgreSqlContainer(POSTGRES_IMAGE).start(),
      startRedis(),
    ]);
    const resources = [];
    let application;
    let maintenanceApplication;
    let interactiveWorker;
    let backgroundWorker;
    let restrictedWorker;
    let generationRuntime;
    try {
      const adminUrl = postgresContainer.getConnectionUri();
      const loginUrls = await bootstrapTestDatabase(adminUrl);
      await runNode("tooling/database/migrate.mjs", {
        DATABASE_URL: loginUrls.migration,
        PRISMA_BIN: prismaBin,
      });
      await runNode("tooling/database/seed.mjs", { DATABASE_URL: adminUrl });

      const [
        apiAdapters,
        restrictedApiAdapters,
        testingAdapters,
        interactiveAdapters,
        backgroundAdapters,
        restrictedAdapters,
        apiBootstrap,
        runtimeConfig,
      ] = await Promise.all([
        import("../../../packages/server-adapters/dist/api/index.js"),
        import("../../../packages/server-adapters/dist/api-restricted/index.js"),
        import("../../../packages/server-adapters/dist/testing/index.js"),
        import("../../../packages/server-adapters/dist/worker-interactive/index.js"),
        import("../../../packages/server-adapters/dist/worker-background/index.js"),
        import("../../../packages/server-adapters/dist/worker-restricted/index.js"),
        import("../../../apps/api/dist/bootstrap/create-api-application.js"),
        import("../../../apps/api/dist/bootstrap/runtime-config.js"),
      ]);
      const admin = await connectAdmin(adminUrl);
      resources.push(admin);
      const clock = new MutableClock();
      const syntheticMemoryFragments = new Map();
      const cache = await apiAdapters.RedisDailyContentCache.connect({
        keyPrefix: `c016-cache-${runOrdinal}`,
        redisUrl: redis.url,
      });
      const connectApiStore = (Store, suffix, extra = {}) =>
        Store.connect({
          applicationName: `c016:${suffix}:${runOrdinal}`,
          connectionLimit: 4,
          connectionString: loginUrls.api,
          expectedDatabaseRole: "daily_energy_api",
          ...extra,
        });
      const [
        authStore,
        consentProfileStore,
        checkinStore,
        dailyGenerationStore,
        dailyInteractionStore,
        dataRightsStore,
        eveningStore,
        matterStore,
        weeklyStore,
        eveningSafetyStore,
      ] = await Promise.all([
        connectApiStore(apiAdapters.PostgresAuthStore, "auth"),
        connectApiStore(apiAdapters.PostgresConsentProfileStore, "consent"),
        connectApiStore(apiAdapters.PostgresCheckinStore, "checkin"),
        connectApiStore(
          apiAdapters.PostgresDailyGenerationStore,
          "generation",
          {
            cache,
            revealDailyMemoryFragment({ ciphertext, keyVersion }) {
              return keyVersion === "synthetic-memory-key-v1"
                ? (syntheticMemoryFragments.get(ciphertext.toString("hex")) ??
                    "")
                : "";
            },
          },
        ),
        connectApiStore(
          apiAdapters.PostgresDailyInteractionStore,
          "interaction",
        ),
        connectApiStore(apiAdapters.PostgresDataRightsStore, "rights"),
        connectApiStore(apiAdapters.PostgresEveningStore, "evening"),
        connectApiStore(apiAdapters.PostgresMatterStore, "matter"),
        connectApiStore(apiAdapters.PostgresWeeklyStore, "weekly"),
        restrictedApiAdapters.PostgresEveningSafetyStore.connect({
          applicationName: `c016:safety:${runOrdinal}`,
          connectionLimit: 2,
          connectionString: loginUrls.safety,
          expectedDatabaseRole: "daily_energy_safety",
        }),
      ]);
      resources.push(
        authStore,
        consentProfileStore,
        checkinStore,
        dailyGenerationStore,
        dailyInteractionStore,
        dataRightsStore,
        eveningStore,
        matterStore,
        weeklyStore,
        eveningSafetyStore,
      );

      let lastCheckinFailure;
      const diagnosticCheckinStore = Object.freeze({
        close: () => checkinStore.close(),
        correct: (input) =>
          checkinStore.correct(input).catch((error) => {
            lastCheckinFailure = safeFailureDiagnostic("correct", error);
            throw error;
          }),
        getToday: (input) =>
          checkinStore.getToday(input).catch((error) => {
            lastCheckinFailure = safeFailureDiagnostic("getToday", error);
            throw error;
          }),
        submit: (input) =>
          checkinStore.submit(input).catch((error) => {
            lastCheckinFailure = safeFailureDiagnostic("submit", error);
            throw error;
          }),
      });

      const keyPrefix = `c016-core-${runOrdinal}`;
      generationRuntime =
        await testingAdapters.PostgresDailyGenerationRuntime.connect({
          applicationName: `c016:generation-runtime:${runOrdinal}`,
          connectionLimit: 4,
          connectionString: loginUrls.interactive,
          expectedDatabaseRole: "daily_energy_interactive",
        });
      const interactiveConfig = workerConfig(
        loginUrls.interactive,
        redis.url,
        keyPrefix,
        interactiveAdapters.workerInteractiveManifest,
        interactiveAdapters.fingerprintCapabilityManifest,
      );
      const startInteractive = () =>
        interactiveAdapters.startWorkerInteractiveInfrastructure(
          interactiveConfig,
          testingAdapters.createInteractiveGenerationHandlers({
            executeIntent: (intentRef) =>
              generationRuntime.executeIntent(intentRef, {
                now: () => clock.now(),
              }),
          }),
        );
      interactiveWorker = await startInteractive();
      backgroundWorker = await backgroundAdapters.startWorkerBackgroundRuntime(
        workerConfig(
          loginUrls.background,
          redis.url,
          keyPrefix,
          backgroundAdapters.workerBackgroundManifest,
          backgroundAdapters.fingerprintCapabilityManifest,
        ),
      );
      restrictedWorker =
        await restrictedAdapters.startWorkerRestrictedInfrastructure(
          workerConfig(
            loginUrls.deletion,
            redis.url,
            keyPrefix,
            restrictedAdapters.workerRestrictedManifest,
            restrictedAdapters.fingerprintCapabilityManifest,
          ),
          restrictedAdapters.createDataTaskHandlers(() => clock.now()),
        );

      const logs = [];
      const config = runtimeConfig.loadRuntimeConfig({
        DAILYENERGY_CONFIG_SCHEMA_VERSION:
          runtimeConfig.API_RUNTIME_CONFIG_SCHEMA_VERSION,
        DAILYENERGY_CONTRACT_BUNDLE_VERSION:
          runtimeConfig.API_CONTRACT_BUNDLE_VERSION,
        DAILYENERGY_ENVIRONMENT: "CI",
        DAILYENERGY_LOG_LEVEL: "DEBUG",
        DAILYENERGY_MAINTENANCE_MODE: "OFF",
        DAILYENERGY_PORT: "0",
        DAILYENERGY_PRODUCT_DATE_POLICY_VERSION:
          runtimeConfig.PRODUCT_DATE_POLICY_VERSION,
        DAILYENERGY_RELEASE_ID: `c016-core-${runOrdinal}`,
        DAILYENERGY_RUNTIME_PROFILE: "API",
        DAILYENERGY_SHUTDOWN_GRACE_MS: "5000",
      });
      const seenFields = new Set();
      const openCommandTransactions = [];
      const policyVersion = "safety-input-policy-v1";
      const classifierVersion = "synthetic-classifier-v1";
      const ruleVersion = "synthetic-rule-v1";
      application = await apiBootstrap.createApiApplication(config, {
        adminAudienceVerifier: {
          verify: (value) => value === "Bearer synthetic-admin-c016",
        },
        authStore,
        checkinStore: diagnosticCheckinStore,
        consentProfileStore,
        dailyGenerationStore,
        dailyInteractionStore,
        dataRightsStore,
        safetyInput: {
          fingerprintKey: randomBytes(32),
          classifierVersion,
          ruleVersion,
          timeoutMs: 500,
          rules: { policyVersion, ruleVersion, evaluate: () => [] },
          classifier: {
            policyVersion,
            classifierVersion,
            async classify(field) {
              assert.deepEqual(Object.keys(field).sort(), [
                "locale",
                "marketRegion",
                "policyVersion",
                "surface",
                "text",
                "textGraphemeCount",
              ]);
              seenFields.add(field.surface);
              openCommandTransactions.push(
                await scalar(
                  admin,
                  `SELECT count(*)::int AS value FROM pg_stat_activity
                  WHERE application_name=ANY($1) AND xact_start IS NOT NULL`,
                  [
                    [
                      `c016:consent:${runOrdinal}`,
                      `c016:matter:${runOrdinal}`,
                      `c016:evening:${runOrdinal}`,
                      `c016:safety:${runOrdinal}`,
                    ],
                  ],
                ),
              );
              if (field.text === "合成不确定") {
                return {
                  decision: "INDETERMINATE",
                  policyVersion,
                  classifierVersion,
                };
              }
              return field.text === "synthetic-safety-trigger"
                ? {
                    decision: "HIGH_RISK",
                    categories: ["SELF_HARM_OR_SUICIDE"],
                    policyVersion,
                    classifierVersion,
                  }
                : {
                    decision: "CLEAR_FOR_DECLARED_USE",
                    policyVersion,
                    classifierVersion,
                  };
            },
          },
        },
        eveningSafetyStore,
        safetyRecoveryStore: eveningSafetyStore,
        eveningStore,
        matterStore,
        ordinaryLogSink: { write: (event) => logs.push(event) },
        productDateClock: clock,
        weeklyStore,
      });
      await application.listen(0, "127.0.0.1");
      const baseUrl = await application.getUrl();

      const firstSession = await requestJson(
        baseUrl,
        "/v1/auth/wechat/session",
        {
          body: { code: "dev:c016-owner:device-a" },
          expectedStatus: 200,
        },
      );
      const tokenA = firstSession.body.data.session_token;
      const authA = authenticated(tokenA);
      assert.equal(firstSession.body.data.consent_required, true);
      assert.doesNotMatch(
        JSON.stringify(firstSession.body),
        /openid|ciphertext/iu,
      );
      const accountId = await scalar(
        admin,
        `SELECT "accountId" AS value FROM app_session_credential
          ORDER BY "issuedAt" DESC LIMIT 1`,
      );
      await admin.query(
        `UPDATE app_user_account SET "createdAt"=$2::timestamptz WHERE id=$1`,
        [accountId, JOURNEY_PRECONDITION_AT],
      );

      const consentCommand = "c016-consent-command-0001";
      await requestJson(baseUrl, "/v1/consent/accept", {
        authorization: authA,
        body: {
          command_ref: consentCommand,
          notice_version: "necessary-consent-v1",
        },
        expectedStatus: 200,
      });
      await requestJson(baseUrl, "/v1/onboarding/complete", {
        authorization: authA,
        body: {
          command_ref: "c016-onboarding-command-0001",
          expression_style: "BALANCED",
          preferred_name: "合成测试者",
        },
        expectedStatus: 200,
      });
      const secondSession = await requestJson(
        baseUrl,
        "/v1/auth/wechat/session",
        {
          body: { code: "dev:c016-owner:device-b" },
          expectedStatus: 200,
        },
      );
      const tokenB = secondSession.body.data.session_token;
      const authB = authenticated(tokenB);
      assert.equal(secondSession.body.data.consent_required, false);
      assert.equal(secondSession.body.data.onboarding_required, false);
      await admin.query(
        `UPDATE app_session_credential SET "issuedAt"=$2::timestamptz
          WHERE "accountId"=$1`,
        [accountId, JOURNEY_PRECONDITION_AT],
      );
      assert.equal(
        await scalar(
          admin,
          "SELECT count(*)::int AS value FROM app_user_account",
        ),
        1,
      );

      const dates = JOURNEY_DATES;
      const resultRefs = [];
      const cachedTodaySamples = [];
      const templateGenerationSamples = [];
      for (const [index, productDate] of dates.entries()) {
        clock.setProductDate(productDate);
        const activeAuth = index % 2 === 0 ? authA : authB;
        const lowMoodDay = index === 2;
        if (index === 0) {
          const withoutCheckin = await requestJson(
            baseUrl,
            "/v1/daily/generation/start",
            {
              authorization: authA,
              body: {
                command_ref: "c016-generation-without-checkin",
                expected_checkin_revision: 1,
              },
              expectedStatus: 422,
            },
          );
          assert.equal(
            withoutCheckin.body.error.code,
            "STATE_PRECONDITION_FAILED",
          );
          const invalidCheckin = await requestJson(
            baseUrl,
            "/v1/daily/checkin/submit",
            {
              authorization: authA,
              body: {
                command_ref: "c016-invalid-checkin",
                energy: "STEADY",
                expected_revision: 0,
                mood: "GOOD",
                sleep: "OKAY",
                unknown: "must-fail",
              },
              expectedStatus: 400,
            },
          );
          assert.deepEqual(invalidCheckin.body.error.details.fields, [
            { field: "$", reason: "unrecognized_keys" },
          ]);
        }
        const checkinBody = {
          command_ref: `c016-checkin-${index}`,
          energy: index % 3 === 0 ? "STEADY" : "HIGH",
          expected_revision: 0,
          mood: lowMoodDay ? "VERY_LOW" : index % 2 === 0 ? "GOOD" : "STEADY",
          sleep: "OKAY",
        };
        lastCheckinFailure = undefined;
        const checkins =
          index === 0
            ? await Promise.all([
                requestJson(baseUrl, "/v1/daily/checkin/submit", {
                  authorization: authA,
                  body: checkinBody,
                }),
                requestJson(baseUrl, "/v1/daily/checkin/submit", {
                  authorization: authB,
                  body: checkinBody,
                }),
              ])
            : [
                await requestJson(baseUrl, "/v1/daily/checkin/submit", {
                  authorization: activeAuth,
                  body: checkinBody,
                }),
              ];
        assert.equal(
          checkins.every(({ response }) => response.status === 200),
          true,
          `CORE_E2E_CHECKIN_FAILED:${JSON.stringify(lastCheckinFailure ?? {})}`,
        );
        assert.equal(
          new Set(checkins.map(({ body }) => body.data.checkin_ref)).size,
          1,
        );

        const generationBody = {
          command_ref: `c016-generation-${index}`,
          expected_checkin_revision: 1,
        };
        const generationStartedAt = performance.now();
        const firstGeneration = await requestJson(
          baseUrl,
          "/v1/daily/generation/start",
          {
            authorization: activeAuth,
            body: generationBody,
            expectedStatus: 200,
          },
        );
        const replayGeneration = await requestJson(
          baseUrl,
          "/v1/daily/generation/start",
          {
            authorization: index === 0 ? authB : activeAuth,
            body: generationBody,
            expectedStatus: 200,
          },
        );
        assert.equal(
          replayGeneration.body.data.intent_ref,
          firstGeneration.body.data.intent_ref,
        );

        if (index === 3) {
          await interactiveWorker.drain();
          interactiveWorker = undefined;
          await backgroundWorker.relayOnce();
          const pending = await requestJson(baseUrl, "/v1/daily/today", {
            authorization: activeAuth,
            expectedStatus: 503,
          });
          assert.equal(pending.body.error.code, "GENERATION_PENDING");
          interactiveWorker = await startInteractive();
          const rebuilt = await interactiveWorker.rebuild();
          assert.ok(rebuilt.publishedOutbox >= 1 || rebuilt.dueRows >= 1);
        }

        const today = await pollUntil(
          `today-${productDate}`,
          async () =>
            requestJson(baseUrl, "/v1/daily/today", {
              authorization: activeAuth,
            }),
          ({ response }) => response.status === 200,
          () => backgroundWorker.relayOnce(),
        );
        if (index !== 3) {
          templateGenerationSamples.push(
            performance.now() - generationStartedAt,
          );
        }
        const resultRef = today.body.data.content.result_id;
        resultRefs.push(resultRef);
        assert.equal(today.body.data.content.product_date, productDate);
        assert.equal(today.body.data.interaction.is_lit, false);
        assert.doesNotMatch(
          JSON.stringify(today.body),
          /provider|model|prompt|seed|guard_epoch|deletion_epoch/iu,
        );
        if (lowMoodDay) {
          assert.match(
            today.body.data.content.state_response,
            /今天的心情很低/u,
          );
          assert.equal(
            await scalar(
              admin,
              `SELECT count(*)::int AS value FROM restricted_safety_event WHERE "accountId"=$1`,
              [accountId],
            ),
            0,
            "S15-I01_STRUCTURED_LOW_MOOD_DOES_NOT_ACTIVATE_SAFETY",
          );
        }

        const sameDayReturn = await requestJson(baseUrl, "/v1/daily/today", {
          authorization: index % 2 === 0 ? authB : authA,
          expectedStatus: 200,
        });
        cachedTodaySamples.push(sameDayReturn.durationMs);
        assert.equal(sameDayReturn.body.data.content.result_id, resultRef);

        if (index === 0) {
          const task = today.body.data.interaction.task;
          const taskAttempts = await Promise.all([
            requestJson(baseUrl, "/v1/daily/interaction/task", {
              authorization: authA,
              body: {
                command_ref: "c016-task-device-a",
                expected_revision: task.revision,
                product_date: productDate,
                status: "COMPLETED",
                task_ref: task.task_id,
              },
            }),
            requestJson(baseUrl, "/v1/daily/interaction/task", {
              authorization: authB,
              body: {
                command_ref: "c016-task-device-b",
                expected_revision: task.revision,
                product_date: productDate,
                status: "SKIPPED",
                task_ref: task.task_id,
              },
            }),
          ]);
          assert.deepEqual(
            taskAttempts.map(({ response }) => response.status).sort(),
            [200, 409],
          );
          assert.equal(
            taskAttempts.find(({ response }) => response.status === 409).body
              .error.code,
            "REVISION_CONFLICT",
          );
        }

        const lightBody = {
          command_ref: `c016-light-${index}`,
          product_date: productDate,
          result_ref: resultRef,
        };
        const lights =
          index === 0
            ? await Promise.all([
                requestJson(baseUrl, "/v1/daily/interaction/light", {
                  authorization: authA,
                  body: lightBody,
                  expectedStatus: 200,
                }),
                requestJson(baseUrl, "/v1/daily/interaction/light", {
                  authorization: authB,
                  body: lightBody,
                  expectedStatus: 200,
                }),
              ])
            : [
                await requestJson(baseUrl, "/v1/daily/interaction/light", {
                  authorization: activeAuth,
                  body: lightBody,
                  expectedStatus: 200,
                }),
              ];
        assert.equal(
          lights.every(({ body }) => body.data.is_lit),
          true,
        );

        await pollUntil(
          `relationship-${productDate}`,
          () =>
            scalar(
              admin,
              `SELECT count(*)::int AS value
                 FROM app_relationship_encounter_link link
                 JOIN app_relationship_cycle cycle ON cycle.id=link."cycleId"
                WHERE cycle."accountId"=(SELECT "accountId" FROM app_session_credential
                  ORDER BY "issuedAt" LIMIT 1)`,
            ),
          (count) => count === index + 1,
          () => backgroundWorker.relayOnce(),
        );

        const currentInteraction = await requestJson(
          baseUrl,
          "/v1/daily/interaction",
          { authorization: activeAuth, expectedStatus: 200 },
        );
        await requestJson(baseUrl, "/v1/evening/save", {
          authorization: activeAuth,
          body: {
            client_context: {
              entry_source: "TODAY_EVENING_CARD",
              view_schema_version: "1.0.0",
            },
            command_ref: `c016-evening-${index}`,
            expected_feedback_revision: 0,
            expected_helpfulness_revision:
              currentInteraction.body.data.helpfulness.revision,
            helpfulness_rating: "HELPFUL",
            overall_feeling: index % 2 === 0 ? "PRETTY_GOOD" : "STEADY",
            product_date: productDate,
          },
          expectedStatus: 200,
        });
        await settleQueue(
          admin,
          backgroundWorker,
          `daily-background-${productDate}`,
        );
      }

      clock.setProductDate(dates.at(-1));
      const weekly = await pollUntil(
        "weekly-seven-day",
        async () => {
          const response = await requestJson(baseUrl, "/v1/weekly/current", {
            authorization: authA,
          });
          if (response.body.error?.code === "DEPENDENCY_UNAVAILABLE") {
            try {
              await weeklyStore.get({
                accountId,
                endProductDate: dates.at(-1),
              });
            } catch (error) {
              throw new Error(
                `CORE_E2E_WEEKLY_ADAPTER:${
                  error instanceof Error ? error.message : "UNKNOWN"
                }`,
                { cause: error },
              );
            }
          }
          return response;
        },
        ({ response, body }) =>
          response.status === 200 && body.data.summary_status === "AVAILABLE",
        () => backgroundWorker.relayOnce(),
      );
      assert.equal(weekly.body.data.coverage.real_state_day_count, 7);
      assert.equal(weekly.body.data.activity.lit_day_count, 7);
      assert.equal(weekly.body.data.days.length, 7);
      assert.equal(
        weekly.body.data.days.every((day) => day.state === "RECORDED"),
        true,
      );

      assert.equal(
        await scalar(
          admin,
          "SELECT count(*)::int AS value FROM runtime_gateway_attempt",
        ),
        0,
      );
      assert.equal(
        await scalar(
          admin,
          "SELECT count(*)::int AS value FROM app_published_daily_result",
        ),
        7,
      );
      assert.equal(
        await scalar(
          admin,
          `SELECT count(*)::int AS value FROM runtime_outbox_event
            WHERE "eventType"='GenerationIntentAccepted'`,
        ),
        7,
      );
      assert.deepEqual(
        (
          await admin.query(
            `SELECT DISTINCT "provenancePayload"->>'generation_mode' AS mode
               FROM app_published_daily_result`,
          )
        ).rows.map(({ mode }) => mode),
        ["CONTROLLED_TEMPLATE"],
      );

      await redis.container.exec(["redis-cli", "FLUSHALL"]);
      const rebuilds = await Promise.all([
        interactiveWorker.rebuild(),
        backgroundWorker.rebuild(),
        restrictedWorker.rebuild(),
      ]);
      assert.ok(rebuilds.some((result) => result.skippedReceipts > 0));
      await settleQueue(admin, backgroundWorker, "redis-loss-background");
      const afterRedisLoss = await requestJson(baseUrl, "/v1/daily/today", {
        authorization: authB,
        expectedStatus: 200,
      });
      assert.equal(
        afterRedisLoss.body.data.content.result_id,
        resultRefs.at(-1),
      );

      const adminDenied = await requestJson(baseUrl, "/v1/admin/ops/overview", {
        authorization: authA,
        expectedStatus: 401,
      });
      assert.equal(adminDenied.body.error.code, "AUTH_ADMIN_REQUIRED");
      const adminView = await requestJson(baseUrl, "/v1/admin/ops/overview", {
        authorization: "Bearer synthetic-admin-c016",
        expectedStatus: 403,
      });
      assert.equal(adminView.body.error.code, "FEATURE_DISABLED");
      const forbiddenAdminMutation = await requestJson(
        baseUrl,
        "/v1/admin/safety/events/synthetic/clear",
        {
          authorization: "Bearer synthetic-admin-c016",
          body: { command_ref: "c016-forbidden-admin-safety" },
          expectedStatus: 404,
        },
      );
      assert.equal(
        forbiddenAdminMutation.body.error.code,
        "RESOURCE_NOT_FOUND",
      );

      const cachedHistoricalDay = await requestJson(
        baseUrl,
        `/v1/daily/by-date/${dates[0]}`,
        { authorization: authA, expectedStatus: 200 },
      );
      assert.equal(
        cachedHistoricalDay.body.data.content.result_id,
        resultRefs[0],
      );

      const deleteResponse = await requestJson(
        baseUrl,
        "/v1/data-rights/delete/day",
        {
          authorization: authA,
          body: {
            command_ref: "c016-delete-day-0001",
            confirmation_version: "data-rights-day-v1",
            confirmed: true,
            expected_revision: 1,
            scope: "DAY",
            target: { product_date: dates[0] },
          },
          expectedStatus: 202,
        },
      );
      const taskRef = deleteResponse.body.data.task_ref;
      const guardedRead = await requestJson(
        baseUrl,
        `/v1/daily/by-date/${dates[0]}`,
        { authorization: authB },
      );
      assert.notEqual(guardedRead.response.status, 200);
      assert.equal(
        await scalar(
          admin,
          `SELECT count(*)::int AS value FROM app_morning_checkin
            WHERE "productDate"=$1::date`,
          [dates[0]],
        ),
        1,
      );
      let deletion;
      try {
        deletion = await pollUntil(
          "day-deletion",
          () =>
            requestJson(baseUrl, `/v1/data-rights/tasks/${taskRef}`, {
              authorization: authA,
            }),
          ({ response, body }) =>
            response.status === 200 && body.data.status === "SUCCEEDED",
          () => backgroundWorker.relayOnce(),
        );
      } catch (error) {
        const diagnostic = (
          await admin.query(
            `SELECT task.state::text AS task_state,task.revision,
                    outbox.state::text AS outbox_state,outbox."attemptCount" AS outbox_attempts,
                    inbox."outcomeCode" AS inbox_outcome
               FROM restricted_data_task task
               LEFT JOIN runtime_outbox_event outbox
                 ON outbox."aggregateRef"=task.id AND outbox."eventType"='DeletionGuarded'
               LEFT JOIN runtime_inbox_receipt inbox
                 ON inbox."eventId"=outbox.id AND inbox."consumerCode"='restricted-data-task'
              WHERE task.id=$1::uuid`,
            [taskRef],
          )
        ).rows;
        throw new Error(
          `CORE_E2E_DAY_DELETION_TIMEOUT:${JSON.stringify(diagnostic)}`,
          { cause: error },
        );
      }
      assert.equal(deletion.body.data.online_erased_at !== undefined, true);
      assert.equal(
        await scalar(
          admin,
          `SELECT count(*)::int AS value FROM app_morning_checkin
            WHERE "productDate"=$1::date`,
          [dates[0]],
        ),
        0,
      );
      const afterDeletion = await requestJson(
        baseUrl,
        `/v1/daily/by-date/${dates[0]}`,
        { authorization: authA, expectedStatus: 422 },
      );
      assert.equal(afterDeletion.body.error.code, "STATE_PRECONDITION_FAILED");
      const weeklyAfterDeletion = await requestJson(
        baseUrl,
        "/v1/weekly/current",
        { authorization: authA, expectedStatus: 200 },
      );
      assert.equal(
        weeklyAfterDeletion.body.data.coverage.real_state_day_count,
        6,
      );
      assert.equal(weeklyAfterDeletion.body.data.activity.lit_day_count, 6);
      assert.equal(
        weeklyAfterDeletion.body.data.days.filter(
          (day) => day.state === "MISSING",
        ).length,
        1,
      );
      await backgroundWorker.rebuild();
      await settleQueue(admin, backgroundWorker, "post-deletion-background");
      assert.equal(
        await scalar(
          admin,
          `SELECT count(*)::int AS value FROM app_morning_checkin
            WHERE "productDate"=$1::date`,
          [dates[0]],
        ),
        0,
      );

      const feedbackCountBeforeSafety = await scalar(
        admin,
        "SELECT count(*)::int AS value FROM app_evening_feedback_record",
      );
      const readEveningFacts = async () =>
        (
          await admin.query(
            `SELECT feedback.revision AS feedback, feedback."overallFeeling"::text AS feeling,
                  encode(feedback."noteCiphertext",'hex') AS note,
                  helpfulness.revision AS helpfulness, helpfulness.rating::text,
                  task.revision AS task, task.status::text,
                  interaction."aggregateRevision" AS aggregate
             FROM app_daily_interaction interaction
             JOIN app_evening_feedback_record feedback ON feedback."interactionId"=interaction.id
             JOIN app_daily_helpfulness_record helpfulness ON helpfulness."interactionId"=interaction.id
             JOIN app_daily_task_state task ON task."interactionId"=interaction.id
            WHERE interaction."accountId"=$1 AND interaction."productDate"=$2`,
            [accountId, dates.at(-1)],
          )
        ).rows;
      const beforeEveningSafety = await readEveningFacts();
      assert.equal(beforeEveningSafety.length, 1);
      const eveningTaskRef = await scalar(
        admin,
        `SELECT task.id AS value FROM app_daily_task_state task
        JOIN app_daily_interaction interaction ON interaction.id=task."interactionId"
        WHERE interaction."accountId"=$1 AND interaction."productDate"=$2`,
        [accountId, dates.at(-1)],
      );
      const uncertainEvening = await requestJson(baseUrl, "/v1/evening/save", {
        authorization: authA,
        body: {
          client_context: {
            entry_source: "EDIT_EXISTING",
            view_schema_version: "1.0.0",
          },
          command_ref: "ai012-evening-unknown",
          expected_feedback_revision: 1,
          expected_helpfulness_revision: 1,
          helpfulness_rating: "HELPFUL",
          note_patch: { operation: "SET", value: "合成不确定" },
          overall_feeling: "STEADY",
          product_date: dates.at(-1),
        },
        expectedStatus: 503,
      });
      assert.equal(uncertainEvening.body.error.code, "SAFETY_INDETERMINATE");
      const safetyResponse = await requestJson(baseUrl, "/v1/evening/save", {
        authorization: authA,
        body: {
          client_context: {
            entry_source: "EDIT_EXISTING",
            view_schema_version: "1.0.0",
          },
          command_ref: "c016-safety-evening-0001",
          expected_feedback_revision: 1,
          expected_helpfulness_revision: 1,
          helpfulness_rating: "HELPFUL",
          note_patch: {
            operation: "SET",
            value: "synthetic-safety-trigger",
          },
          overall_feeling: "PRETTY_GOOD",
          task_patch: {
            task_ref: eveningTaskRef,
            expected_revision: beforeEveningSafety[0].task,
            status: "COMPLETED",
          },
          product_date: dates.at(-1),
        },
        expectedStatus: 409,
      });
      assert.equal(safetyResponse.body.error.code, "SAFETY_OVERLAY");
      assert.equal(safetyResponse.body.error.safety_view.state, "ACTIVE");
      assert.ok(seenFields.has("EVENING_NOTE"));
      assert.deepEqual(
        await readEveningFacts(),
        beforeEveningSafety,
        "S15-E08_MULTIFIELD_EVENING_WRITE_NOT_COMMITTED",
      );
      const profileSnapshot = () =>
        scalar(
          admin,
          `SELECT jsonb_build_object('revision',revision,'style',"expressionStyle",'name',encode("preferredNameCiphertext",'hex')) AS value
          FROM app_user_profile WHERE "accountId"=$1`,
          [accountId],
        );
      const priorProfile = await profileSnapshot();
      const changedName = await requestJson(baseUrl, "/v1/profile/update", {
        authorization: authA,
        body: {
          command_ref: "ai012-profile-update-risk",
          expected_revision: priorProfile.revision,
          expression_style: "GENTLE",
          preferred_name: "synthetic-safety-trigger",
        },
        expectedStatus: 409,
      });
      assert.equal(changedName.body.error.code, "SAFETY_OVERLAY");
      assert.doesNotMatch(
        JSON.stringify(changedName.body),
        /合成测试者|synthetic-safety-trigger|SELF_HARM|classifier|fingerprint/iu,
      );
      assert.deepEqual(await profileSnapshot(), priorProfile);
      await proveSafetyInputs(
        baseUrl,
        admin,
        seenFields,
        openCommandTransactions,
      );
      assert.ok(openCommandTransactions.length >= 11);
      assert.ok(openCommandTransactions.every((count) => count === 0));
      assert.doesNotMatch(
        JSON.stringify(safetyResponse.body),
        /synthetic-safety-trigger|SELF_HARM|classifier|ruleVersion/iu,
      );
      const safetyToday = await requestJson(baseUrl, "/v1/daily/today", {
        authorization: authA,
        expectedStatus: 409,
      });
      assert.equal(safetyToday.body.error.code, "SAFETY_BLOCKED");
      const safetyCheckin = await requestJson(
        baseUrl,
        "/v1/daily/checkin/submit",
        {
          authorization: authB,
          body: {
            command_ref: "c016-safety-blocked-checkin",
            energy: "STEADY",
            expected_revision: 0,
            mood: "STEADY",
            sleep: "OKAY",
          },
          expectedStatus: 409,
        },
      );
      assert.equal(safetyCheckin.body.error.code, "SAFETY_BLOCKED");
      const safetyBlocked = await requestJson(
        baseUrl,
        "/v1/daily/interaction/light",
        {
          authorization: authB,
          body: {
            command_ref: "c016-safety-blocked-light",
            product_date: dates.at(-1),
            result_ref: resultRefs.at(-1),
          },
          expectedStatus: 409,
        },
      );
      assert.equal(safetyBlocked.body.error.code, "SAFETY_BLOCKED");
      assert.equal(
        await scalar(
          admin,
          "SELECT count(*)::int AS value FROM app_evening_feedback_record",
        ),
        feedbackCountBeforeSafety,
      );
      assert.equal(
        await scalar(
          admin,
          "SELECT count(*)::int AS value FROM runtime_gateway_attempt",
        ),
        0,
      );

      const cachedTodayP95Ms = percentile95(cachedTodaySamples);
      const templateGenerationP95Ms = percentile95(templateGenerationSamples);
      assert.equal(cachedTodaySamples.length, 7);
      assert.equal(templateGenerationSamples.length, 6);
      assert.ok(
        cachedTodayP95Ms <= CACHED_TODAY_P95_BUDGET_MS,
        `CORE_E2E_CACHED_TODAY_P95_EXCEEDED:${Math.ceil(cachedTodayP95Ms)}`,
      );
      assert.ok(
        templateGenerationP95Ms <= TEMPLATE_GENERATION_P95_BUDGET_MS,
        `CORE_E2E_TEMPLATE_GENERATION_P95_EXCEEDED:${Math.ceil(templateGenerationP95Ms)}`,
      );
      console.log(
        `CORE_E2E_PERFORMANCE_OK:cached_today_p95_ms=${Math.ceil(cachedTodayP95Ms)}:cached_samples=7:template_generation_p95_ms=${Math.ceil(templateGenerationP95Ms)}:generation_samples=6`,
      );
      clock.setProductDate(JOURNEY_NEXT_PRODUCT_DATE);
      const crossDaySafety = await requestJson(baseUrl, "/v1/daily/today", {
        authorization: authA,
        expectedStatus: 409,
      });
      assert.equal(crossDaySafety.body.error.code, "SAFETY_BLOCKED");

      const current = await requestJson(baseUrl, "/v1/safety/current", {
        authorization: authA,
        expectedStatus: 200,
      });
      const active = current.body.data;
      assert.equal(active.state, "ACTIVE");
      assert.ok(active.safety_continuation_token);
      const continuation = {
        "X-Safety-Continuation": active.safety_continuation_token,
      };
      const safetyLaunch = await requestJson(baseUrl, "/v1/bootstrap/launch", {
        headers: continuation,
        expectedStatus: 200,
      });
      assert.deepEqual(Object.keys(safetyLaunch.body.data).sort(), [
        "route",
        "safety",
      ]);
      assert.equal(safetyLaunch.body.data.route, "SAFE_001");
      await requestJson(baseUrl, "/v1/profile", {
        headers: continuation,
        expectedStatus: 401,
      });
      const recoveryVersion = active.blocks.find(
        ({ kind }) => kind === "RECOVERY_ACTION",
      ).block_id;
      const startRecovery = {
        command_ref: "ai013-recovery-start-001",
        expected_safety_revision: active.revision,
        recovery_action_version: recoveryVersion,
      };
      await requestJson(baseUrl, "/v1/safety/recovery/confirm", {
        headers: continuation,
        body: { ...startRecovery, recovery_ref: "invalid-recovery-001" },
        expectedStatus: 409,
      });
      const start = await requestJson(baseUrl, "/v1/safety/recovery/start", {
        headers: continuation,
        body: startRecovery,
        expectedStatus: 200,
      });
      const pending = start.body.data;
      assert.equal(pending.state, "RECOVERY_PENDING");
      assert.equal(pending.revision, active.revision + 1);
      assert.ok(pending.recovery_ref);
      const duplicate = await requestJson(
        baseUrl,
        "/v1/safety/recovery/start",
        {
          headers: continuation,
          body: startRecovery,
          expectedStatus: 200,
        },
      );
      assert.deepEqual(duplicate.body.data, pending);
      await requestJson(baseUrl, "/v1/daily/today", {
        authorization: authA,
        expectedStatus: 409,
      });
      const confirmRecovery = {
        command_ref: "ai013-recovery-confirm-001",
        expected_safety_revision: pending.revision,
        recovery_action_version: recoveryVersion,
        recovery_ref: pending.recovery_ref,
      };
      const clear = await requestJson(baseUrl, "/v1/safety/recovery/confirm", {
        headers: continuation,
        body: confirmRecovery,
        expectedStatus: 200,
      });
      assert.equal(clear.body.data.state, "CLEAR");
      assert.equal(clear.body.data.revision, pending.revision + 1);
      assert.equal(clear.body.data.safety_continuation_token, undefined);
      await requestJson(baseUrl, "/v1/safety/current", {
        headers: continuation,
        expectedStatus: 401,
      });
      const confirmed = await requestJson(
        baseUrl,
        "/v1/safety/recovery/confirm",
        {
          authorization: authA,
          body: confirmRecovery,
          expectedStatus: 200,
        },
      );
      assert.deepEqual(confirmed.body.data, clear.body.data);

      maintenanceApplication = await apiBootstrap.createApiApplication(
        runtimeConfig.loadRuntimeConfig({
          DAILYENERGY_CONFIG_SCHEMA_VERSION:
            runtimeConfig.API_RUNTIME_CONFIG_SCHEMA_VERSION,
          DAILYENERGY_CONTRACT_BUNDLE_VERSION:
            runtimeConfig.API_CONTRACT_BUNDLE_VERSION,
          DAILYENERGY_ENVIRONMENT: "CI",
          DAILYENERGY_LOG_LEVEL: "DEBUG",
          DAILYENERGY_MAINTENANCE_MODE: "BLOCKING",
          DAILYENERGY_PORT: "0",
          DAILYENERGY_PRODUCT_DATE_POLICY_VERSION:
            runtimeConfig.PRODUCT_DATE_POLICY_VERSION,
          DAILYENERGY_RELEASE_ID: `c016-maintenance-${runOrdinal}`,
          DAILYENERGY_RUNTIME_PROFILE: "API",
          DAILYENERGY_SHUTDOWN_GRACE_MS: "5000",
        }),
        { ordinaryLogSink: { write: (event) => logs.push(event) } },
      );
      await maintenanceApplication.listen(0, "127.0.0.1");
      const maintenance = await requestJson(
        await maintenanceApplication.getUrl(),
        "/v1/bootstrap/launch",
        { expectedStatus: 403 },
      );
      assert.equal(maintenance.body.error.code, "MAINTENANCE_BLOCKING");

      const queuePayloads = (
        await admin.query(
          `SELECT "allowlistedPayload","guardEpochs" FROM runtime_outbox_event`,
        )
      ).rows;
      assert.doesNotMatch(
        JSON.stringify(queuePayloads),
        /preferred_name|checkin|mood|energy|sleep|note|prompt|expression|provider|openid/iu,
      );
      assert.doesNotMatch(
        JSON.stringify(logs),
        /合成测试者|合成不确定|合成支持说明|synthetic-safety-trigger|SELF_HARM|openid|authorization|prompt/iu,
      );
      await t.test(
        "AI-014 Daily v2 grant revocation reaches another HTTP session",
        async () => {
          const memory = await interactiveAdapters.PostgresMemoryStore.connect({
            applicationName: "ai014-http-memory",
            connectionString: loginUrls.interactive,
            expectedDatabaseRole: "daily_energy_interactive",
          });
          resources.push(memory);
          await verifyDailyMemoryRevocation({
            baseUrl,
            admin,
            authStore,
            memory,
            clock,
            fragments: syntheticMemoryFragments,
            logs,
          });
        },
      );
    } finally {
      await maintenanceApplication?.close().catch(() => undefined);
      await application?.close().catch(() => undefined);
      await restrictedWorker?.drain().catch(() => undefined);
      await backgroundWorker?.drain().catch(() => undefined);
      await interactiveWorker?.drain().catch(() => undefined);
      await generationRuntime?.close().catch(() => undefined);
      for (const resource of resources.reverse()) {
        await resource.close?.().catch(() => undefined);
        await resource.end?.().catch(() => undefined);
      }
      await Promise.allSettled([
        redis.container.stop(),
        postgresContainer.stop(),
      ]);
    }
  },
);
