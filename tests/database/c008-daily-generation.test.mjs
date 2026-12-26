#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import test from "node:test";

import {
  bootstrapTestDatabase,
  loadPg,
  loadTestcontainers,
  POSTGRES_IMAGE,
  runNode,
} from "./container-harness.mjs";

const integrationEnabled = process.env.DATABASE_INTEGRATION === "1";
const prismaBin = path.resolve(
  "node_modules/.bin",
  process.platform === "win32" ? "prisma.CMD" : "prisma",
);
const baseNow = new Date("2026-08-24T02:00:00.000Z");
const productDate = "2026-08-24";

function bytes(value) {
  return createHash("sha256").update(value, "utf8").digest();
}

async function connect(Client, connectionString, applicationName) {
  const client = new Client({
    application_name: applicationName,
    connectionString,
  });
  await client.connect();
  await client.query("SET TIME ZONE 'UTC'");
  await client.query("SET search_path TO daily_energy, pg_catalog");
  return client;
}

async function createReadyDay(
  stores,
  protectDevelopmentSubject,
  keyVersion,
  ordinal,
  stableSubject = `synthetic:c008:subject:${ordinal}`,
) {
  const now = new Date(baseNow.getTime() + ordinal * 1_000);
  const session = await stores.auth.establishSession({
    identity: {
      keyVersion: "synthetic-key-v1",
      providerCode: "WECHAT_MINIAPP",
      subjectCiphertext: bytes(`c008:identity:${ordinal}`),
      subjectLookupToken: bytes(`c008:lookup:${ordinal}`),
    },
    newAccount: {
      ownerScopeToken: bytes(`c008:owner:${ordinal}`),
      stableSubjectCiphertext: protectDevelopmentSubject(stableSubject),
      stableSubjectKeyVersion: keyVersion,
    },
    now,
    session: {
      expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60_000),
      issuedAt: now,
      tokenHash: bytes(`c008:session:${ordinal}`),
    },
  });
  assert.equal(session.status, "ACTIVE");
  if (session.status !== "ACTIVE") {
    throw new Error("C008_ACCOUNT_SETUP_FAILED");
  }
  const accountId = session.session.accountId;
  assert.equal(
    (
      await stores.consent.acceptConsent({
        accountId,
        commandRef: `c008-consent-${ordinal}`,
        normalizedPayloadFingerprint: bytes(`c008:consent:${ordinal}`),
        noticeVersion: "necessary-consent-v1",
        now: new Date(now.getTime() + 1),
      })
    ).status,
    "ACCEPTED",
  );
  assert.equal(
    (
      await stores.consent.completeOnboarding({
        accountId,
        commandRef: `c008-onboarding-${ordinal}`,
        expressionStyle: "BALANCED",
        normalizedPayloadFingerprint: bytes(`c008:onboarding:${ordinal}`),
        now: new Date(now.getTime() + 2),
      })
    ).status,
    "ACCEPTED",
  );
  assert.equal(
    (
      await stores.checkin.submit({
        accountId,
        commandRef: `c008-checkin-${ordinal}`,
        energy: "STEADY",
        mood: "GOOD",
        normalizedPayloadFingerprint: bytes(`c008:checkin:${ordinal}`),
        now: new Date(now.getTime() + 3),
        productDate,
        productDatePolicyVersion: "product-date-v1",
        sleep: "OKAY",
      })
    ).status,
    "ACCEPTED",
  );
  return accountId;
}

async function startGeneration(store, accountId, ordinal, fingerprint) {
  return store.start({
    accountId,
    commandRef: `c008-generation-${ordinal}`,
    expectedCheckinRevision: 1,
    normalizedPayloadFingerprint: bytes(fingerprint),
    now: new Date(baseNow.getTime() + ordinal * 1_000 + 10),
    productDate,
    productDatePolicyVersion: "product-date-v1",
  });
}

async function acceptedEnvelope(admin, intentRef) {
  return outboxEnvelope(admin, intentRef, "GenerationIntentAccepted");
}

async function outboxEnvelope(admin, aggregateRef, eventType) {
  const row = (
    await admin.query(
      `SELECT id,"aggregateRef","aggregateRevision","eventType",
              "eventVersion","guardEpochs","createdAt"
         FROM runtime_outbox_event
        WHERE "aggregateRef"=$1 AND "eventType"=$2`,
      [aggregateRef, eventType],
    )
  ).rows[0];
  assert.ok(row);
  return {
    aggregateRef: row.aggregateRef,
    aggregateRevision: row.aggregateRevision,
    contract: "dailyenergy.job",
    eventId: row.id,
    eventType: row.eventType,
    eventVersion: row.eventVersion,
    guardEpochs: Object.fromEntries(
      Object.entries(row.guardEpochs).map(([key, value]) => [
        key,
        String(value),
      ]),
    ),
    occurredAt: row.createdAt.toISOString(),
    queueVersion: 1,
  };
}

async function claimIntent(queueStore, handler, envelope) {
  const consumed = await queueStore.consumeInbox(
    "interactive-generation",
    envelope,
    (transaction) => handler.handle(envelope, transaction),
  );
  assert.equal(consumed.outcomeCode, "GENERATION_CLAIMED");
  assert.equal(consumed.terminal, false);
}

async function waitForSafetyWriters(observer) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await observer.query("SELECT pg_stat_clear_snapshot()");
    const {
      rows: [result],
    } = await observer.query(
      `SELECT count(*)::int AS waiting FROM pg_stat_activity
       WHERE application_name='c012-evening-safety-store' AND wait_event_type='Lock'`,
    );
    if (result.waiting === 2) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("AI012_SAFETY_WRITERS_NOT_BLOCKED");
}

async function verifySafetyResourceRegistry(admin, safety, store) {
  const resource = {
    categories: ["MEDICAL_EMERGENCY"],
    contact_method: "SYSTEM_ACTION",
    contact_value: "SYNTHETIC_ACTION",
    display_name: "合成资源",
    emergency_priority: 1,
    kind: "MEDICAL_EMERGENCY",
    review_due_at: "2026-09-01T00:00:00.000Z",
    reviewed_at: "2026-08-20T00:00:00.000Z",
    rollback_registry_version: "synthetic-safety-prev",
    source_checked_at: "2026-08-19T00:00:00.000Z",
    source_publisher: "Synthetic publisher",
    source_url: "https://source.example.invalid/candidate",
  };
  const selectedId = randomUUID();
  const inputs = [
    [selectedId, "eligible", "CN", "ACTIVE", resource, true],
    [randomUUID(), "other-market", "GB", "ACTIVE", resource, true],
    [randomUUID(), "staged", "CN", "STAGED", resource, true],
    [randomUUID(), "disabled", "CN", "DISABLED", resource, true],
    [
      randomUUID(),
      "timed-out",
      "CN",
      "ACTIVE",
      {
        ...resource,
        review_due_at: baseNow.toISOString(),
      },
      true,
    ],
    [
      randomUUID(),
      "unapproved",
      "CN",
      "ACTIVE",
      {
        ...resource,
        contact_method: "HTTPS",
        contact_value: "https://other.example.invalid/link",
      },
      true,
    ],
    [randomUUID(), "unbound", "CN", "ACTIVE", resource, false],
  ];
  for (const [id, code, region, state, payload, intact] of inputs) {
    await admin.query(
      `INSERT INTO system_safety_resource_entry
         (id,"registryVersion","entryCode","regionCode","localeCode","contentPayload",
          "contentFingerprint",state)
       SELECT $1,'synthetic-safety-registry',$2,$3,'zh-CN',$4::jsonb,
         CASE WHEN $6::boolean THEN sha256(convert_to(($4::jsonb)::text,'UTF8'))
              ELSE sha256(convert_to('synthetic-mismatch','UTF8')) END,$5::"CatalogStatus"`,
      [id, code, region, JSON.stringify(payload), state, intact],
    );
  }
  const lookup = {
    registryVersion: "synthetic-safety-registry",
    marketRegion: "CN",
    locale: "zh-CN",
    now: baseNow,
    allowedHttpsHosts: ["allowed.example.invalid"],
    allowedSystemActions: ["SYNTHETIC_ACTION"],
  };
  assert.deepEqual(await store.listSafetyResources(lookup), {
    status: "AVAILABLE",
    excludedCount: 3,
    entries: [
      {
        resourceRef: selectedId,
        categories: ["MEDICAL_EMERGENCY"],
        kind: "MEDICAL_EMERGENCY",
        contactMethod: "SYSTEM_ACTION",
        contactValue: "SYNTHETIC_ACTION",
        displayName: "合成资源",
        priority: 1,
      },
    ],
  });
  assert.deepEqual(
    await store.listSafetyResources({
      ...lookup,
      registryVersion: "other-registry",
    }),
    { status: "AVAILABLE", entries: [], excludedCount: 0 },
  );
  assert.deepEqual(
    await store.listSafetyResources({ ...lookup, marketRegion: "UNKNOWN" }),
    { status: "UNAVAILABLE" },
  );
  await assert.rejects(
    safety.query(
      `UPDATE system_safety_resource_entry SET state='DISABLED' WHERE id=$1`,
      [selectedId],
    ),
    { code: "42501" },
  );
}

test(
  "C-008 real PostgreSQL idempotent generation, publication and guard fences",
  {
    skip: integrationEnabled
      ? false
      : "set DATABASE_INTEGRATION=1 to run the real PostgreSQL 18 harness",
  },
  async () => {
    const { PostgreSqlContainer } = await loadTestcontainers();
    const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
    const adminUrl = container.getConnectionUri();
    const resources = [];
    try {
      const loginUrls = await bootstrapTestDatabase(adminUrl);
      await runNode("tooling/database/migrate.mjs", {
        DATABASE_URL: loginUrls.migration,
        PRISMA_BIN: prismaBin,
      });
      await runNode("tooling/database/seed.mjs", { DATABASE_URL: adminUrl });
      const { Client } = loadPg();
      const admin = await connect(Client, adminUrl, "c008-admin");
      const api = await connect(Client, loginUrls.api, "c008-api-observer");
      const interactive = await connect(
        Client,
        loginUrls.interactive,
        "c008-interactive-observer",
      );
      const safety = await connect(Client, loginUrls.safety, "c008-safety");
      const deletion = await connect(
        Client,
        loginUrls.deletion,
        "c008-deletion",
      );
      resources.push(admin, api, interactive, safety, deletion);

      const apiAdapters =
        await import("../../packages/server-adapters/dist/api/index.js");
      const restrictedApiAdapters =
        await import("../../packages/server-adapters/dist/api-restricted/index.js");
      const testingAdapters =
        await import("../../packages/server-adapters/dist/testing/index.js");
      const auth = await apiAdapters.PostgresAuthStore.connect({
        applicationName: "c008-auth-store",
        connectionLimit: 4,
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const consent = await apiAdapters.PostgresConsentProfileStore.connect({
        applicationName: "c008-consent-store",
        connectionLimit: 4,
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const checkin = await apiAdapters.PostgresCheckinStore.connect({
        applicationName: "c008-checkin-store",
        connectionLimit: 4,
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const generation = await apiAdapters.PostgresDailyGenerationStore.connect(
        {
          applicationName: "c008-generation-store",
          connectionLimit: 8,
          connectionString: loginUrls.api,
          expectedDatabaseRole: "daily_energy_api",
        },
      );
      const dailyInteraction =
        await apiAdapters.PostgresDailyInteractionStore.connect({
          applicationName: "c010-daily-interaction-store",
          connectionLimit: 8,
          connectionString: loginUrls.api,
          expectedDatabaseRole: "daily_energy_api",
        });
      const evening = await apiAdapters.PostgresEveningStore.connect({
        applicationName: "c012-evening-store",
        connectionLimit: 8,
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const eveningSafety =
        await restrictedApiAdapters.PostgresEveningSafetyStore.connect({
          applicationName: "c012-evening-safety-store",
          connectionLimit: 4,
          connectionString: loginUrls.safety,
          expectedDatabaseRole: "daily_energy_safety",
        });
      const runtime =
        await testingAdapters.PostgresDailyGenerationRuntime.connect({
          applicationName: "c008-generation-runtime",
          connectionLimit: 8,
          connectionString: loginUrls.interactive,
          expectedDatabaseRole: "daily_energy_interactive",
        });
      const queueStore = await testingAdapters.PostgresQueueStore.connect({
        applicationName: "c008-queue-store",
        connectionLimit: 4,
        connectionString: loginUrls.interactive,
        expectedDatabaseRole: "daily_energy_interactive",
        profile: "worker-interactive",
      });
      const backgroundQueueStore =
        await testingAdapters.PostgresQueueStore.connect({
          applicationName: "c011-background-queue-store",
          connectionLimit: 4,
          connectionString: loginUrls.background,
          expectedDatabaseRole: "daily_energy_background",
          profile: "worker-background",
        });
      resources.push(
        auth,
        consent,
        checkin,
        generation,
        dailyInteraction,
        evening,
        eveningSafety,
        runtime,
        queueStore,
        backgroundQueueStore,
      );
      const stores = { auth, consent, checkin };
      const handlers =
        testingAdapters.createInteractiveGenerationHandlers(runtime);
      const acceptedHandler = handlers.find(
        ({ eventType }) => eventType === "GenerationIntentAccepted",
      );
      assert.ok(acceptedHandler);
      const dayLitHandler = testingAdapters.createDayLitHandlers()[0];
      assert.ok(dayLitHandler);

      const accountId = await createReadyDay(
        stores,
        apiAdapters.protectDevelopmentSubject,
        apiAdapters.DEVELOPMENT_SUBJECT_KEY_VERSION,
        1,
      );
      const concurrentStarts = await Promise.all([
        startGeneration(generation, accountId, 1, "c008:start:a"),
        generation.start({
          accountId,
          commandRef: "c008-generation-concurrent",
          expectedCheckinRevision: 1,
          normalizedPayloadFingerprint: bytes("c008:start:b"),
          now: new Date(baseNow.getTime() + 1_010),
          productDate,
          productDatePolicyVersion: "product-date-v1",
        }),
      ]);
      assert.deepEqual(concurrentStarts.map(({ status }) => status).sort(), [
        "ACCEPTED",
        "DUPLICATE",
      ]);
      const intentRef = concurrentStarts[0].value.intent_ref;
      assert.equal(concurrentStarts[1].value.intent_ref, intentRef);
      const accepted = await acceptedEnvelope(admin, intentRef);
      await claimIntent(queueStore, acceptedHandler, accepted);

      const outcomes = await Promise.all([
        runtime.executeIntent(intentRef, {
          now: () => new Date(baseNow.getTime() + 2_000),
        }),
        runtime.executeIntent(intentRef, {
          now: () => new Date(baseNow.getTime() + 2_000),
        }),
      ]);
      assert.deepEqual(outcomes.sort(), ["PUBLISHED", "RETURN_EXISTING"]);
      const counts = (
        await admin.query(
          `SELECT
             (SELECT count(*)::int FROM app_generation_intent
               WHERE "accountId"=$1 AND "targetProductDate"=$2) AS intents,
             (SELECT count(*)::int FROM app_generation_input_snapshot s
               JOIN app_generation_intent i ON i.id=s."generationIntentId"
              WHERE i."accountId"=$1 AND i."targetProductDate"=$2) AS snapshots,
             (SELECT count(*)::int FROM app_published_daily_result
               WHERE "accountId"=$1 AND "productDate"=$2) AS results,
             (SELECT count(*)::int FROM runtime_outbox_event
               WHERE "aggregateRef"=$3 AND "eventType"='GenerationIntentAccepted') AS accepted_events,
             (SELECT count(*)::int FROM runtime_outbox_event
               WHERE "aggregateRef"=(SELECT "publishedResultRef" FROM app_generation_intent WHERE id=$3)
                 AND "eventType"='DailyResultPublished') AS published_events`,
          [accountId, productDate, intentRef],
        )
      ).rows[0];
      assert.deepEqual(counts, {
        accepted_events: 1,
        intents: 1,
        published_events: 1,
        results: 1,
        snapshots: 1,
      });
      assert.equal(
        (
          await queueStore.consumeInbox(
            "interactive-generation",
            accepted,
            (transaction) => acceptedHandler.handle(accepted, transaction),
          )
        ).duplicate,
        true,
      );
      assert.equal(
        await runtime.executeIntent(intentRef, {
          now: () => new Date(baseNow.getTime() + 2_100),
        }),
        "RETURN_EXISTING",
      );

      const historicalBeforePreferenceChange = (
        await admin.query(
          `SELECT "expressionCorePayload","resultFingerprint"
             FROM app_published_daily_result
            WHERE "accountId"=$1 AND "productDate"=$2`,
          [accountId, productDate],
        )
      ).rows[0];
      const initialSnapshot = (
        await admin.query(
          `SELECT snapshot."snapshotPayload"->'profile'->>'expression_style' AS style,
                  snapshot."snapshotPayload"->'profile'->>'revision' AS revision
             FROM app_generation_input_snapshot snapshot
             JOIN app_generation_intent intent
               ON intent.id=snapshot."generationIntentId"
            WHERE intent."accountId"=$1 AND intent."targetProductDate"=$2`,
          [accountId, productDate],
        )
      ).rows[0];
      assert.deepEqual(initialSnapshot, { revision: "1", style: "BALANCED" });
      const preferenceUpdate = await consent.updateProfile({
        accountId,
        commandRef: "ai005-profile-style-gentle",
        expectedRevision: 1,
        expressionStyle: "GENTLE",
        normalizedPayloadFingerprint: bytes("ai005:profile-style:gentle"),
        now: new Date(baseNow.getTime() + 2_200),
        operationCode: "PROFILE_UPDATE",
      });
      assert.equal(preferenceUpdate.status, "ACCEPTED");
      const futureProductDate = "2026-08-25";
      assert.equal(
        (
          await checkin.submit({
            accountId,
            commandRef: "ai005-future-checkin",
            energy: "STEADY",
            mood: "GOOD",
            normalizedPayloadFingerprint: bytes("ai005:future-checkin"),
            now: new Date(baseNow.getTime() + 2_300),
            productDate: futureProductDate,
            productDatePolicyVersion: "product-date-v1",
            sleep: "OKAY",
          })
        ).status,
        "ACCEPTED",
      );
      assert.equal(
        (
          await generation.start({
            accountId,
            commandRef: "ai005-future-generation",
            expectedCheckinRevision: 1,
            normalizedPayloadFingerprint: bytes("ai005:future-generation"),
            now: new Date(baseNow.getTime() + 2_400),
            productDate: futureProductDate,
            productDatePolicyVersion: "product-date-v1",
          })
        ).status,
        "ACCEPTED",
      );
      const snapshotsAfterPreferenceChange = (
        await admin.query(
          `SELECT intent."targetProductDate"::text AS product_date,
                  snapshot."snapshotPayload"->'profile'->>'expression_style' AS style,
                  snapshot."snapshotPayload"->'profile'->>'revision' AS revision
             FROM app_generation_input_snapshot snapshot
             JOIN app_generation_intent intent
               ON intent.id=snapshot."generationIntentId"
            WHERE intent."accountId"=$1
            ORDER BY intent."targetProductDate"`,
          [accountId],
        )
      ).rows;
      assert.deepEqual(snapshotsAfterPreferenceChange, [
        { product_date: productDate, revision: "1", style: "BALANCED" },
        { product_date: futureProductDate, revision: "2", style: "GENTLE" },
      ]);
      const historicalAfterPreferenceChange = (
        await admin.query(
          `SELECT "expressionCorePayload","resultFingerprint"
             FROM app_published_daily_result
            WHERE "accountId"=$1 AND "productDate"=$2`,
          [accountId, productDate],
        )
      ).rows[0];
      assert.deepEqual(
        historicalAfterPreferenceChange,
        historicalBeforePreferenceChange,
        "AI-005 style changes must not rewrite an existing snapshot or published result",
      );

      const today = await generation.getToday({ accountId, productDate });
      assert.equal(today.status, "FOUND");
      if (today.status !== "FOUND") {
        throw new Error("C008_TODAY_MISSING");
      }
      assert.equal(today.value.content.product_date, productDate);
      assert.equal(today.value.interaction.task.status, "UNMARKED");
      assert.doesNotMatch(
        JSON.stringify(today.value),
        /score|provenance|user_ref|seed|fingerprint/iu,
      );
      const history = await generation.getByDate({ accountId, productDate });
      assert.equal(history.status, "FOUND");
      assert.equal(
        history.status === "FOUND" && history.value.checkin?.write_window,
        "CLOSED",
      );
      assert.equal(
        (await startGeneration(generation, accountId, 1, "c008:start:a"))
          .status,
        "DUPLICATE",
      );
      assert.equal(
        (await startGeneration(generation, accountId, 1, "c008:start:conflict"))
          .status,
        "IDEMPOTENCY_CONFLICT",
      );

      const sessionId = (
        await admin.query(
          `SELECT id FROM app_session_credential
            WHERE "accountId"=$1 ORDER BY "issuedAt" DESC,id LIMIT 1`,
          [accountId],
        )
      ).rows[0]?.id;
      assert.equal(typeof sessionId, "string");
      assert.deepEqual(
        await dailyInteraction.openToday({
          accountId,
          openedAt: new Date("2026-08-24T19:59:00.000Z"),
          productDate,
          resultId: today.value.interaction.result_id,
          sessionId,
        }),
        { status: "RECORDED" },
      );
      const interestedInput = {
        accountId,
        commandRef: "c010-task-interested",
        expectedRevision: 1,
        normalizedPayloadFingerprint: bytes("c010:task:interested"),
        now: new Date(baseNow.getTime() + 3_000),
        productDate,
        productDatePolicyVersion: "product-date-v1",
        sessionId,
        status: "INTERESTED",
        taskRef: today.value.interaction.task.task_id,
      };
      const interested = await dailyInteraction.updateTask(interestedInput);
      assert.equal(interested.status, "ACCEPTED");
      assert.equal(
        interested.status === "ACCEPTED" && interested.value.task.revision,
        2,
      );
      assert.equal(
        interested.status === "ACCEPTED" && interested.value.is_lit,
        false,
      );
      assert.equal(
        (await dailyInteraction.updateTask(interestedInput)).status,
        "DUPLICATE",
      );
      assert.equal(
        (
          await dailyInteraction.updateTask({
            ...interestedInput,
            normalizedPayloadFingerprint: bytes("c010:task:changed-payload"),
          })
        ).status,
        "IDEMPOTENCY_CONFLICT",
      );

      const concurrentTaskUpdates = await Promise.all([
        dailyInteraction.updateTask({
          ...interestedInput,
          commandRef: "c010-task-completed",
          expectedRevision: 2,
          normalizedPayloadFingerprint: bytes("c010:task:completed"),
          status: "COMPLETED",
        }),
        dailyInteraction.updateTask({
          ...interestedInput,
          commandRef: "c010-task-skipped",
          expectedRevision: 2,
          normalizedPayloadFingerprint: bytes("c010:task:skipped"),
          status: "SKIPPED",
        }),
      ]);
      assert.deepEqual(
        concurrentTaskUpdates.map(({ status }) => status).sort(),
        ["ACCEPTED", "REVISION_CONFLICT"],
      );
      const currentInteraction = await dailyInteraction.get({
        accountId,
        productDate,
      });
      assert.equal(currentInteraction.status, "FOUND");
      if (currentInteraction.status !== "FOUND") {
        throw new Error("C010_INTERACTION_MISSING");
      }
      assert.equal(currentInteraction.value.task.revision, 3);
      assert.equal(currentInteraction.value.is_lit, false);
      assert.equal(
        (
          await dailyInteraction.updateTask({
            ...interestedInput,
            commandRef: "c010-task-noop",
            expectedRevision: 3,
            normalizedPayloadFingerprint: bytes("c010:task:noop"),
            status: currentInteraction.value.task.status,
          })
        ).status,
        "DUPLICATE",
      );
      const continued = await dailyInteraction.updateTask({
        ...interestedInput,
        commandRef: "c010-task-continuation",
        expectedRevision: 3,
        normalizedPayloadFingerprint: bytes("c010:task:continuation"),
        now: new Date("2026-08-24T20:05:00.000Z"),
        status: "UNMARKED",
      });
      assert.equal(continued.status, "ACCEPTED");
      assert.equal(
        continued.status === "ACCEPTED" && continued.value.task.revision,
        4,
      );
      await admin.query("BEGIN");
      await admin.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1::text,$2::bigint))",
        [accountId, 20_400],
      );
      const boundaryWait = dailyInteraction.updateTask({
        ...interestedInput,
        commandRef: "c010-task-lock-crosses-expiry",
        expectedRevision: 4,
        normalizedPayloadFingerprint: bytes("c010:task:lock-crosses-expiry"),
        now: new Date("2026-08-24T20:29:59.950Z"),
        status: "INTERESTED",
      });
      await new Promise((resolve) => setTimeout(resolve, 100));
      await admin.query("COMMIT");
      assert.equal((await boundaryWait).status, "VIEW_CONTINUATION_EXPIRED");
      assert.equal(
        (
          await dailyInteraction.updateTask({
            ...interestedInput,
            commandRef: "c010-task-expired",
            expectedRevision: 4,
            normalizedPayloadFingerprint: bytes("c010:task:expired"),
            now: new Date("2026-08-24T20:31:00.000Z"),
            status: "INTERESTED",
          })
        ).status,
        "VIEW_CONTINUATION_EXPIRED",
      );
      const taskHistory = await generation.getByDate({
        accountId,
        productDate,
      });
      assert.equal(taskHistory.status, "FOUND");
      assert.equal(
        taskHistory.status === "FOUND" &&
          taskHistory.value.interaction?.task.status,
        "UNMARKED",
      );

      const lightInput = {
        accountId,
        commandRef: "c011-light-device-a",
        normalizedPayloadFingerprint: bytes("c011:light:device-a"),
        now: new Date("2026-08-24T20:05:00.000Z"),
        productDate,
        productDatePolicyVersion: "product-date-v1",
        resultRef: today.value.interaction.result_id,
        sessionId,
      };
      const concurrentLights = await Promise.all([
        dailyInteraction.lightDay(lightInput),
        dailyInteraction.lightDay({
          ...lightInput,
          commandRef: "c011-light-device-b",
          normalizedPayloadFingerprint: bytes("c011:light:device-b"),
        }),
      ]);
      assert.deepEqual(concurrentLights.map(({ status }) => status).sort(), [
        "ACCEPTED",
        "DUPLICATE",
      ]);
      assert.equal(
        (await dailyInteraction.lightDay(lightInput)).status,
        "DUPLICATE",
      );
      assert.equal(
        (
          await dailyInteraction.lightDay({
            ...lightInput,
            normalizedPayloadFingerprint: bytes("c011:light:changed"),
          })
        ).status,
        "IDEMPOTENCY_CONFLICT",
      );
      const lightRows = await admin.query(
        `SELECT light.id
           FROM app_daily_light_fact light
           JOIN app_daily_interaction interaction
             ON interaction.id=light."interactionId"
          WHERE interaction."accountId"=$1 AND interaction."productDate"=$2`,
        [accountId, productDate],
      );
      assert.equal(lightRows.rowCount, 1);
      const lightId = lightRows.rows[0].id;
      assert.equal(
        (
          await admin.query(
            `SELECT count(*)::int AS count FROM runtime_outbox_event
              WHERE "aggregateRef"=$1 AND "eventType"='DayLit'`,
            [lightId],
          )
        ).rows[0].count,
        1,
      );
      const dayLitEnvelope = await outboxEnvelope(admin, lightId, "DayLit");
      const concurrentRelationshipEvents = [
        dayLitEnvelope,
        { ...dayLitEnvelope, eventId: randomUUID() },
      ];
      const relationshipOutcomes = await Promise.all(
        concurrentRelationshipEvents.map((event) =>
          backgroundQueueStore.consumeInbox(
            "background-relationship",
            event,
            (transaction) => dayLitHandler.handle(event, transaction),
          ),
        ),
      );
      assert.deepEqual(
        relationshipOutcomes.map(({ outcomeCode }) => outcomeCode).sort(),
        ["RELATIONSHIP_EXISTS", "RELATIONSHIP_LINKED"],
      );
      assert.equal(
        (
          await backgroundQueueStore.consumeInbox(
            "background-relationship",
            dayLitEnvelope,
            (transaction) => dayLitHandler.handle(dayLitEnvelope, transaction),
          )
        ).duplicate,
        true,
      );
      assert.equal(
        (
          await admin.query(
            `SELECT count(*)::int AS count FROM app_relationship_cycle
              WHERE "accountId"=$1 AND "activeSlot" IS TRUE`,
            [accountId],
          )
        ).rows[0].count,
        1,
      );
      assert.equal(
        (
          await admin.query(
            `SELECT count(*)::int AS count
               FROM app_relationship_encounter_link
              WHERE "sourceLightId"=$1`,
            [lightId],
          )
        ).rows[0].count,
        1,
      );
      const litToday = await generation.getToday({ accountId, productDate });
      assert.equal(litToday.status, "FOUND");
      assert.deepEqual(
        litToday.status === "FOUND" && litToday.value.relationship,
        {
          eligible_nodes: ["FIRST_MEETING"],
          encounter_day_count: 1,
          node_display: {
            body: "先从今天这一小步开始，不急着把彼此说得很熟。",
            copy_version: "relationship-continuity-copy-v1",
            title: "今天是第一次相遇",
            token: "FIRST_MEETING",
          },
          projection_version: "relationship-projection-v1",
          stage: "NEWLY_MET",
        },
      );
      const firstNodeReplay = await generation.getToday({
        accountId,
        productDate,
      });
      assert.equal(firstNodeReplay.status, "FOUND");
      assert.equal(
        firstNodeReplay.status === "FOUND" &&
          firstNodeReplay.value.relationship.node_display,
        undefined,
      );

      async function addRelationshipDay(targetProductDate, ordinal) {
        const dayStart = new Date(`${targetProductDate}T02:00:00.000Z`);
        assert.equal(
          (
            await checkin.submit({
              accountId,
              commandRef: `ai007-checkin-${ordinal}`,
              energy: "STEADY",
              mood: "GOOD",
              normalizedPayloadFingerprint: bytes(
                `ai007:checkin:${targetProductDate}`,
              ),
              now: dayStart,
              productDate: targetProductDate,
              productDatePolicyVersion: "product-date-v1",
              sleep: "OKAY",
            })
          ).status,
          "ACCEPTED",
        );
        const started = await generation.start({
          accountId,
          commandRef: `ai007-generation-${ordinal}`,
          expectedCheckinRevision: 1,
          normalizedPayloadFingerprint: bytes(
            `ai007:generation:${targetProductDate}`,
          ),
          now: new Date(dayStart.getTime() + 1_000),
          productDate: targetProductDate,
          productDatePolicyVersion: "product-date-v1",
        });
        assert.equal(started.status, "ACCEPTED");
        assert.ok("value" in started);
        const targetIntentRef = started.value.intent_ref;
        const acceptedEvent = await acceptedEnvelope(admin, targetIntentRef);
        await claimIntent(queueStore, acceptedHandler, acceptedEvent);
        assert.equal(
          await runtime.executeIntent(targetIntentRef, {
            now: () => new Date(dayStart.getTime() + 2_000),
          }),
          "PUBLISHED",
        );
        const beforeLight = await generation.getToday({
          accountId,
          productDate: targetProductDate,
        });
        assert.equal(beforeLight.status, "FOUND");
        assert.ok(beforeLight.status === "FOUND");
        assert.equal(
          (
            await dailyInteraction.openToday({
              accountId,
              openedAt: new Date(dayStart.getTime() + 3_000),
              productDate: targetProductDate,
              resultId: beforeLight.value.interaction.result_id,
              sessionId,
            })
          ).status,
          "RECORDED",
        );
        const light = await dailyInteraction.lightDay({
          accountId,
          commandRef: `ai007-light-${ordinal}`,
          normalizedPayloadFingerprint: bytes(
            `ai007:light:${targetProductDate}`,
          ),
          now: new Date(dayStart.getTime() + 4_000),
          productDate: targetProductDate,
          productDatePolicyVersion: "product-date-v1",
          resultRef: beforeLight.value.interaction.result_id,
          sessionId,
        });
        assert.equal(light.status, "ACCEPTED");
        assert.ok("value" in light);
        const targetLightId = (
          await admin.query(
            `SELECT light.id
               FROM app_daily_light_fact light
               JOIN app_daily_interaction interaction
                 ON interaction.id=light."interactionId"
              WHERE interaction."accountId"=$1
                AND interaction."productDate"=$2::date`,
            [accountId, targetProductDate],
          )
        ).rows[0]?.id;
        assert.equal(typeof targetLightId, "string");
        const event = await outboxEnvelope(admin, targetLightId, "DayLit");
        const consumed = await backgroundQueueStore.consumeInbox(
          "background-relationship",
          event,
          (transaction) => dayLitHandler.handle(event, transaction),
        );
        assert.equal(consumed.outcomeCode, "RELATIONSHIP_LINKED");
        const snapshot = (
          await admin.query(
            `SELECT snapshot."snapshotPayload"->'relationship' AS relationship
               FROM app_generation_input_snapshot snapshot
               JOIN app_generation_intent intent
                 ON intent.id=snapshot."generationIntentId"
              WHERE intent."accountId"=$1
                AND intent."targetProductDate"=$2::date`,
            [accountId, targetProductDate],
          )
        ).rows[0]?.relationship;
        return {
          snapshot,
          today: await generation.getToday({
            accountId,
            productDate: targetProductDate,
          }),
        };
      }

      const relationshipDates = [
        "2026-08-27",
        "2026-08-29",
        "2026-09-01",
        "2026-09-02",
        "2026-09-04",
        "2026-09-08",
      ];
      for (const [index, targetProductDate] of relationshipDates.entries()) {
        const count = index + 2;
        const result = await addRelationshipDay(targetProductDate, count);
        assert.equal(result.today.status, "FOUND");
        assert.ok(result.today.status === "FOUND");
        assert.equal(result.snapshot.encounter_day_count, count - 1);
        assert.equal(
          result.snapshot.stage,
          count - 1 < 3
            ? "NEWLY_MET"
            : count - 1 < 7
              ? "BECOMING_FAMILIAR"
              : "FIRST_WEEK_RECORDED",
        );
        const expectedNode =
          count === 3
            ? "STYLE_CALIBRATION_AVAILABLE"
            : count === 7
              ? "FIRST_SEVEN_DAY_REVIEW_AVAILABLE"
              : undefined;
        assert.equal(
          result.today.value.relationship.node_display?.token,
          expectedNode,
        );
        assert.equal(
          result.today.value.relationship.encounter_day_count,
          count,
        );
        assert.equal(
          result.today.value.relationship.stage,
          count < 3
            ? "NEWLY_MET"
            : count < 7
              ? "BECOMING_FAMILIAR"
              : "FIRST_WEEK_RECORDED",
        );
        if (expectedNode !== undefined) {
          const replay = await generation.getToday({
            accountId,
            productDate: targetProductDate,
          });
          assert.equal(replay.status, "FOUND");
          assert.equal(
            replay.status === "FOUND" && replay.value.relationship.node_display,
            undefined,
          );
        }
      }

      const relationshipReceipts = await admin.query(
        `SELECT receipt."nodeCode",receipt."outcomeCode",
                octet_length(receipt."sourceFingerprint") AS fingerprint_bytes
           FROM app_relationship_node_receipt receipt
           JOIN app_relationship_cycle cycle ON cycle.id=receipt."cycleId"
          WHERE cycle."accountId"=$1
          ORDER BY receipt."nodeCode"`,
        [accountId],
      );
      assert.deepEqual(relationshipReceipts.rows, [
        {
          fingerprint_bytes: 32,
          nodeCode: "FIRST_MEETING",
          outcomeCode: "PUBLISHED",
        },
        {
          fingerprint_bytes: 32,
          nodeCode: "FIRST_SEVEN_DAY_REVIEW_AVAILABLE",
          outcomeCode: "PUBLISHED",
        },
        {
          fingerprint_bytes: 32,
          nodeCode: "STYLE_CALIBRATION_AVAILABLE",
          outcomeCode: "PUBLISHED",
        },
      ]);
      await assert.rejects(
        admin.query(
          `INSERT INTO app_relationship_node_receipt
            (id,"cycleId","nodeCode","sourceFingerprint","outcomeCode",
             "retentionPolicyVersion","retentionScope","retentionAnchorAt")
           SELECT gen_random_uuid(),cycle.id,'FIRST_MEETING',decode(repeat('00',32),'hex'),
                  'PUBLISHED','retention-policy-v1','RELATIONSHIP_DATA',clock_timestamp()
             FROM app_relationship_cycle cycle
            WHERE cycle."accountId"=$1 AND cycle."activeSlot" IS TRUE`,
          [accountId],
        ),
        /duplicate key/u,
      );
      const historicalAfterRelationshipGrowth = (
        await admin.query(
          `SELECT "expressionCorePayload","resultFingerprint"
             FROM app_published_daily_result
            WHERE "accountId"=$1 AND "productDate"=$2`,
          [accountId, productDate],
        )
      ).rows[0];
      assert.deepEqual(
        historicalAfterRelationshipGrowth,
        historicalAfterPreferenceChange,
        "AI-007 current relationship growth must not rewrite historical output",
      );

      const cycleBeforeSourceRemoval = (
        await admin.query(
          `SELECT revision,"projectionFingerprint"
             FROM app_relationship_cycle
            WHERE "accountId"=$1 AND "activeSlot" IS TRUE`,
          [accountId],
        )
      ).rows[0];
      await admin.query(
        `DELETE FROM app_relationship_encounter_link link
          USING app_relationship_cycle cycle
          WHERE link."cycleId"=cycle.id AND cycle."accountId"=$1
            AND link."productDate"='2026-09-08'::date`,
        [accountId],
      );
      const cycleAfterSourceRemoval = (
        await admin.query(
          `SELECT revision,"projectionFingerprint"
             FROM app_relationship_cycle
            WHERE "accountId"=$1 AND "activeSlot" IS TRUE`,
          [accountId],
        )
      ).rows[0];
      assert.equal(
        cycleAfterSourceRemoval.revision,
        cycleBeforeSourceRemoval.revision + 1,
      );
      assert.notDeepEqual(
        cycleAfterSourceRemoval.projectionFingerprint,
        cycleBeforeSourceRemoval.projectionFingerprint,
      );
      const afterRemoval = await generation.getToday({
        accountId,
        productDate: "2026-09-04",
      });
      assert.equal(afterRemoval.status, "FOUND");
      assert.deepEqual(
        afterRemoval.status === "FOUND" && afterRemoval.value.relationship,
        {
          eligible_nodes: [
            "FIRST_MEETING",
            "STYLE_CALIBRATION_AVAILABLE",
            "IMPORTANT_MATTER_INVITE_AVAILABLE",
          ],
          encounter_day_count: 6,
          projection_version: "relationship-projection-v1",
          stage: "BECOMING_FAMILIAR",
        },
      );
      const recrossed = await addRelationshipDay("2026-09-10", 8);
      assert.equal(recrossed.today.status, "FOUND");
      assert.equal(
        recrossed.today.status === "FOUND" &&
          recrossed.today.value.relationship.encounter_day_count,
        7,
      );
      assert.equal(
        recrossed.today.status === "FOUND" &&
          recrossed.today.value.relationship.node_display,
        undefined,
        "ordinary source removal must not replay the seven-day node",
      );
      const recent = await dailyInteraction.listHistory({
        accountId,
        productDate,
      });
      assert.equal(recent.status, "FOUND");
      assert.equal(recent.status === "FOUND" && recent.value.items.length, 7);
      assert.deepEqual(recent.status === "FOUND" && recent.value.items[0], {
        product_date: productDate,
        state: "RECORDED",
        is_lit: true,
        has_result: true,
        has_evening_feedback: false,
      });

      const relationshipDeletionTaskRef = randomUUID();
      const cutoffAt = new Date("2026-08-24T20:10:00.000Z");
      await admin.query(
        `INSERT INTO restricted_data_task
          (id,"accountId",kind,scope,"targetType","targetKey","activeSlot",
           state,revision,"confirmationVersion","requestedAt","guardedAt",
           "startedAt","onlineErasedAt","finishedAt","failureScopeCodes",
           "backupPurgeDeadline","retentionPolicyVersion","retentionAnchorAt")
         VALUES ($1,$2,'DELETE','RELATIONSHIP_DATA','RELATIONSHIP_DATA','SELF',
                 NULL,'SUCCEEDED',2,'confirmation-v1',$3,$3,$3,$3,$3,
                 ARRAY[]::text[],$4,'retention-policy-v1',$3)`,
        [
          relationshipDeletionTaskRef,
          accountId,
          cutoffAt,
          new Date(cutoffAt.getTime() + 35 * 24 * 60 * 60_000),
        ],
      );
      await admin.query(
        `INSERT INTO restricted_deletion_guard
          (id,"accountId",scope,"targetKey",revision,"deletionEpoch",
           "taskRef","semanticBlockedAt","releasedAt","retentionPolicyVersion",
           "retentionAnchorAt")
         VALUES (gen_random_uuid(),$1,'RELATIONSHIP_DATA','SELF',2,1,$2,$3,$3,
                 'retention-policy-v1',$3)`,
        [accountId, relationshipDeletionTaskRef, cutoffAt],
      );
      await admin.query(
        `UPDATE app_relationship_cycle
            SET state='CLOSED_BY_DELETION',"activeSlot"=NULL,"closedAt"=$2
          WHERE "accountId"=$1 AND "activeSlot" IS TRUE`,
        [accountId, cutoffAt],
      );
      const replayEnvelope = {
        ...dayLitEnvelope,
        eventId: randomUUID(),
        occurredAt: new Date(cutoffAt.getTime() + 1_000).toISOString(),
      };
      const cutoffReplay = await backgroundQueueStore.consumeInbox(
        "background-relationship",
        replayEnvelope,
        (transaction) => dayLitHandler.handle(replayEnvelope, transaction),
      );
      assert.equal(cutoffReplay.outcomeCode, "SOURCE_BEFORE_CUTOFF");
      assert.equal(
        (
          await admin.query(
            `SELECT count(*)::int AS count
               FROM app_relationship_encounter_link link
               JOIN app_relationship_cycle cycle ON cycle.id=link."cycleId"
              WHERE cycle."accountId"=$1 AND cycle."activeSlot" IS TRUE`,
            [accountId],
          )
        ).rows[0].count,
        0,
      );

      await admin.query(
        `DELETE FROM app_relationship_node_receipt receipt
          USING app_relationship_cycle cycle
          WHERE receipt."cycleId"=cycle.id AND cycle."accountId"=$1`,
        [accountId],
      );
      await admin.query(
        `DELETE FROM app_relationship_encounter_link link
          USING app_relationship_cycle cycle
          WHERE link."cycleId"=cycle.id AND cycle."accountId"=$1`,
        [accountId],
      );
      await admin.query(
        `DELETE FROM app_relationship_cycle WHERE "accountId"=$1`,
        [accountId],
      );
      const newCycle = await addRelationshipDay("2026-09-12", 9);
      assert.equal(newCycle.today.status, "FOUND");
      assert.deepEqual(
        newCycle.today.status === "FOUND" && newCycle.today.value.relationship,
        {
          eligible_nodes: ["FIRST_MEETING"],
          encounter_day_count: 1,
          node_display: {
            body: "先从今天这一小步开始，不急着把彼此说得很熟。",
            copy_version: "relationship-continuity-copy-v1",
            title: "今天是第一次相遇",
            token: "FIRST_MEETING",
          },
          projection_version: "relationship-projection-v1",
          stage: "NEWLY_MET",
        },
        "a completed relationship deletion permits a fresh cycle without old facts",
      );

      const eveningRead = await evening.get({
        accountId,
        now: new Date("2026-08-24T12:00:00.000Z"),
        openForContinuation: true,
        productDate,
        sessionId,
      });
      assert.equal(eveningRead.status, "FOUND");
      assert.deepEqual(
        eveningRead.status === "FOUND" && eveningRead.value.helpfulness,
        { rating: "UNRATED", revision: 0 },
      );
      const eveningRequest = {
        command_ref: "c012-evening-first",
        product_date: productDate,
        expected_feedback_revision: 0,
        expected_helpfulness_revision: 0,
        overall_feeling: "STEADY",
        helpfulness_rating: "HELPFUL",
        task_patch: {
          task_ref: today.value.interaction.task.task_id,
          expected_revision: 4,
          status: "COMPLETED",
        },
        client_context: {
          entry_source: "TODAY_EVENING_CARD",
          view_schema_version: "1.0.0",
        },
      };
      const eveningSaved = await evening.save({
        accountId,
        normalizedPayloadFingerprint: bytes("c012:evening:first"),
        now: new Date("2026-08-24T12:00:01.000Z"),
        productDatePolicyVersion: "product-date-v1",
        request: eveningRequest,
        sessionId,
      });
      assert.equal(eveningSaved.status, "ACCEPTED");
      assert.deepEqual(
        eveningSaved.status === "ACCEPTED" && {
          feedback: eveningSaved.value.feedback?.revision,
          helpfulness: eveningSaved.value.helpfulness.revision,
          task: eveningSaved.value.task.revision,
          taskStatus: eveningSaved.value.task.status,
        },
        { feedback: 1, helpfulness: 1, task: 5, taskStatus: "COMPLETED" },
      );
      const beforeConflict = await admin.query(
        `SELECT feedback.revision AS feedback,helpfulness.revision AS helpfulness,
                task.revision AS task,interaction."aggregateRevision" AS aggregate
           FROM app_daily_interaction interaction
           JOIN app_evening_feedback_record feedback
             ON feedback."interactionId"=interaction.id
           JOIN app_daily_helpfulness_record helpfulness
             ON helpfulness."interactionId"=interaction.id
           JOIN app_daily_task_state task ON task."interactionId"=interaction.id
          WHERE interaction."accountId"=$1 AND interaction."productDate"=$2`,
        [accountId, productDate],
      );
      const eveningConflict = await evening.save({
        accountId,
        normalizedPayloadFingerprint: bytes("c012:evening:conflict"),
        now: new Date("2026-08-24T12:00:02.000Z"),
        productDatePolicyVersion: "product-date-v1",
        request: {
          ...eveningRequest,
          command_ref: "c012-evening-conflict",
          expected_feedback_revision: 1,
          expected_helpfulness_revision: 0,
          overall_feeling: "PRETTY_GOOD",
          task_patch: {
            ...eveningRequest.task_patch,
            expected_revision: 5,
            status: "SKIPPED",
          },
        },
        sessionId,
      });
      assert.equal(eveningConflict.status, "REVISION_CONFLICT");
      const afterConflict = await admin.query(
        `SELECT feedback.revision AS feedback,helpfulness.revision AS helpfulness,
                task.revision AS task,interaction."aggregateRevision" AS aggregate
           FROM app_daily_interaction interaction
           JOIN app_evening_feedback_record feedback
             ON feedback."interactionId"=interaction.id
           JOIN app_daily_helpfulness_record helpfulness
             ON helpfulness."interactionId"=interaction.id
           JOIN app_daily_task_state task ON task."interactionId"=interaction.id
          WHERE interaction."accountId"=$1 AND interaction."productDate"=$2`,
        [accountId, productDate],
      );
      assert.deepEqual(afterConflict.rows[0], beforeConflict.rows[0]);

      const notePlaintext = "今天把最难的一步拆小了。";
      const protectedNote = {
        ciphertext: bytes(`c012:protected:${notePlaintext}`),
        keyVersion: "synthetic-evening-note-v1",
      };
      const eveningWithNote = await evening.save({
        accountId,
        normalizedPayloadFingerprint: bytes("c012:evening:note"),
        note: protectedNote,
        now: new Date("2026-08-24T12:00:03.000Z"),
        productDatePolicyVersion: "product-date-v1",
        request: {
          ...eveningRequest,
          command_ref: "c012-evening-note",
          expected_feedback_revision: 1,
          expected_helpfulness_revision: 1,
          overall_feeling: "PRETTY_GOOD",
          note_patch: { operation: "SET", value: notePlaintext },
          task_patch: undefined,
        },
        sessionId,
      });
      assert.equal(eveningWithNote.status, "ACCEPTED");
      const noteRow = (
        await admin.query(
          `SELECT "noteCiphertext","noteKeyVersion",revision
             FROM app_evening_feedback_record
            WHERE "interactionId" IN (
              SELECT id FROM app_daily_interaction
               WHERE "accountId"=$1 AND "productDate"=$2
            )`,
          [accountId, productDate],
        )
      ).rows[0];
      assert.equal(noteRow.noteKeyVersion, protectedNote.keyVersion);
      assert.equal(noteRow.revision, 2);
      assert.notEqual(noteRow.noteCiphertext.toString("utf8"), notePlaintext);
      const weeklyEveningSource = (
        await admin.query(
          `SELECT "feedbackRevision","overallFeeling"
             FROM list_c013_weekly_source_days($1,$2::date)
            WHERE "productDate"=$2::date::text`,
          [accountId, productDate],
        )
      ).rows[0];
      assert.deepEqual(weeklyEveningSource, {
        feedbackRevision: 2,
        overallFeeling: "PRETTY_GOOD",
      });
      const noteOnlyClear = await evening.save({
        accountId,
        normalizedPayloadFingerprint: bytes("c012:evening:note-clear"),
        now: new Date("2026-08-24T12:00:04.000Z"),
        productDatePolicyVersion: "product-date-v1",
        request: {
          ...eveningRequest,
          command_ref: "c012-evening-note-clear",
          expected_feedback_revision: 2,
          expected_helpfulness_revision: 1,
          overall_feeling: "PRETTY_GOOD",
          note_patch: { operation: "CLEAR" },
          task_patch: undefined,
        },
        sessionId,
      });
      assert.equal(noteOnlyClear.status, "ACCEPTED");
      const afterNoteOnly = (
        await admin.query(
          `SELECT "feedbackRevision","overallFeeling"
             FROM list_c013_weekly_source_days($1,$2::date)
            WHERE "productDate"=$2::date::text`,
          [accountId, productDate],
        )
      ).rows[0];
      assert.deepEqual(afterNoteOnly, weeklyEveningSource);
      const weeklySourceEvents = (
        await admin.query(
          `SELECT "aggregateRevision","allowlistedPayload","guardEpochs"
             FROM runtime_outbox_event
            WHERE "aggregateRef" IN (
              SELECT id FROM app_daily_interaction
               WHERE "accountId"=$1 AND "productDate"=$2
            ) AND "eventType"='WeeklySourceChanged'
            ORDER BY "aggregateRevision"`,
          [accountId, productDate],
        )
      ).rows;
      assert.equal(weeklySourceEvents.length, 7);
      assert.equal(
        new Set(weeklySourceEvents.map((row) => row.aggregateRevision)).size,
        7,
      );
      for (const event of weeklySourceEvents) {
        assert.deepEqual(Object.keys(event.guardEpochs).sort(), [
          "deletion",
          "safety",
        ]);
        assert.equal(event.allowlistedPayload.product_date, productDate);
        assert.doesNotMatch(
          JSON.stringify(event),
          /note|cipher|instruction|mood|energy|sleep|expression|prompt/iu,
        );
      }

      const c010DeletionTaskRef = randomUUID();
      await admin.query(
        `INSERT INTO restricted_data_task
          (id,"accountId",kind,scope,"targetType","targetKey","activeSlot",
           state,revision,"confirmationVersion","requestedAt",
           "failureScopeCodes","retentionPolicyVersion","retentionAnchorAt")
         VALUES ($1,$2,'DELETE','DAY','DAY',$3,true,'QUEUED',1,
                 'confirmation-v1',$4,ARRAY[]::text[],
                 'retention-policy-v1',$4)`,
        [c010DeletionTaskRef, accountId, productDate, baseNow],
      );
      await deletion.query(
        `INSERT INTO restricted_deletion_guard
          (id,"accountId",scope,"targetKey",revision,"deletionEpoch",
           "taskRef","semanticBlockedAt","retentionPolicyVersion",
           "retentionAnchorAt")
         VALUES (gen_random_uuid(),$1,'DAY',$2,1,1,$3,$4,
                 'retention-policy-v1',$4)`,
        [accountId, productDate, c010DeletionTaskRef, baseNow],
      );
      assert.equal(
        (
          await dailyInteraction.updateTask({
            ...interestedInput,
            commandRef: "c010-task-after-delete",
            expectedRevision: 4,
            normalizedPayloadFingerprint: bytes("c010:task:after-delete"),
            status: "COMPLETED",
          })
        ).status,
        "STATE_PRECONDITION_FAILED",
      );
      const guardedHistory = await dailyInteraction.listHistory({
        accountId,
        productDate,
      });
      assert.equal(guardedHistory.status, "FOUND");
      assert.deepEqual(
        guardedHistory.status === "FOUND" && guardedHistory.value.items[0],
        {
          product_date: productDate,
          state: "MISSING",
          is_lit: false,
          has_result: false,
          has_evening_feedback: false,
        },
      );

      const safetyAccountId = await createReadyDay(
        stores,
        apiAdapters.protectDevelopmentSubject,
        apiAdapters.DEVELOPMENT_SUBJECT_KEY_VERSION,
        8,
      );
      await verifySafetyResourceRegistry(admin, safety, eveningSafety);
      const safetyInput = {
        accountId: safetyAccountId,
        categoryCodes: ["SELF_HARM_OR_SUICIDE"],
        classifierVersion: "synthetic-classifier-v1",
        commandRef: "c012-evening-high-risk",
        irreversibleFingerprint: bytes("c012:high-risk:decision"),
        now: new Date(baseNow.getTime() + 8_100),
        policyVersion: "safety-v1",
        ruleVersion: "safety-rules-v1",
        surfaceCode: "EVE-001",
      };
      const safetyActivated = await eveningSafety.activate(safetyInput);
      assert.equal(safetyActivated.status, "ACCEPTED");
      assert.equal(
        safetyActivated.status === "ACCEPTED" && safetyActivated.view.state,
        "ACTIVE",
      );
      assert.equal(
        (await eveningSafety.activate(safetyInput)).status,
        "DUPLICATE",
      );
      assert.equal(
        (
          await eveningSafety.activate({
            ...safetyInput,
            irreversibleFingerprint: bytes("c012:high-risk:changed"),
          })
        ).status,
        "IDEMPOTENCY_CONFLICT",
      );
      const safetyFacts = (
        await admin.query(
          `SELECT
             (SELECT count(*)::int FROM restricted_safety_decision
               WHERE "accountId"=$1) AS decisions,
             (SELECT count(*)::int FROM restricted_safety_event
               WHERE "accountId"=$1) AS events,
             (SELECT count(*)::int FROM restricted_safety_response_plan
               WHERE "accountId"=$1) AS plans,
             (SELECT count(*)::int FROM app_evening_feedback_record feedback
               JOIN app_daily_interaction interaction
                 ON interaction.id=feedback."interactionId"
              WHERE interaction."accountId"=$1) AS feedback,
             (SELECT state::text FROM restricted_safety_state
               WHERE "accountId"=$1) AS state,
             (SELECT count(*)::int FROM runtime_outbox_event outbox
               JOIN restricted_safety_state safety ON safety.id=outbox."aggregateRef"
               WHERE safety."accountId"=$1 AND outbox."eventType"='SafetyActivated')
               AS outbox`,
          [safetyAccountId],
        )
      ).rows[0];
      assert.deepEqual(safetyFacts, {
        decisions: 1,
        events: 1,
        feedback: 0,
        outbox: 1,
        plans: 1,
        state: "ACTIVE",
      });

      // Force a failure on the final write of the real adapter transaction.
      const secondSafetyInput = {
        ...safetyInput,
        classifierVersion: undefined,
        commandRef: "ai012-second-high-risk",
        now: new Date(baseNow.getTime() + 8_200),
      };
      await admin.query(
        `ALTER TABLE runtime_outbox_event ADD CONSTRAINT ai012_reject_second_activation
           CHECK ("eventType"<>'SafetyActivated' OR "aggregateRevision"<>2) NOT VALID`,
      );
      try {
        await assert.rejects(eveningSafety.activate(secondSafetyInput), {
          code: "23514",
          constraint: "ai012_reject_second_activation",
        });
        const afterRollback = (
          await admin.query(
            `SELECT state.revision,state."guardEpoch"::text AS epoch,
                    (SELECT count(*)::int FROM restricted_safety_decision
                      WHERE "accountId"=$1) AS decisions,
                    (SELECT count(*)::int FROM restricted_safety_event
                      WHERE "accountId"=$1) AS events,
                    (SELECT count(*)::int FROM restricted_safety_response_plan
                      WHERE "accountId"=$1) AS plans,
                    (SELECT count(*)::int FROM runtime_outbox_event
                      WHERE "aggregateRef"=state.id AND "eventType"='SafetyActivated')
                      AS outbox
               FROM restricted_safety_state state WHERE state."accountId"=$1`,
            [safetyAccountId],
          )
        ).rows[0];
        assert.deepEqual(afterRollback, {
          revision: 1,
          epoch: "1",
          decisions: 1,
          events: 1,
          plans: 1,
          outbox: 1,
        });
      } finally {
        await admin.query(
          `ALTER TABLE runtime_outbox_event DROP CONSTRAINT ai012_reject_second_activation`,
        );
      }
      await admin.query("BEGIN");
      await admin.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1::text,20400))",
        [safetyAccountId],
      );
      const concurrent = Promise.allSettled([
        eveningSafety.activate(secondSafetyInput),
        eveningSafety.activate(secondSafetyInput),
      ]);
      try {
        await waitForSafetyWriters(admin);
      } finally {
        await admin.query("ROLLBACK");
      }
      const attempts = (await concurrent).map((attempt) => {
        assert.equal(attempt.status, "fulfilled");
        return attempt.value;
      });
      assert.deepEqual(attempts.map(({ status }) => status).sort(), [
        "ACCEPTED",
        "DUPLICATE",
      ]);
      assert.deepEqual(attempts[0].view, attempts[1].view);
      assert.equal(attempts[0].view.revision, 2);
      const finalEvent = (
        await admin.query(
          `SELECT to_jsonb(event) AS evidence,
                  outbox."allowlistedPayload" AS payload, outbox."guardEpochs" AS epochs,
                  outbox."expiresAt"-outbox."retentionAnchorAt"=interval '720 hours' AS outbox_ttl
             FROM restricted_safety_state state
             JOIN restricted_safety_event event ON event.id=state."latestEventRef"
             JOIN runtime_outbox_event outbox ON outbox."aggregateRef"=state.id
              AND outbox."aggregateRevision"=state.revision AND outbox."eventType"='SafetyActivated'
            WHERE state."accountId"=$1`,
          [safetyAccountId],
        )
      ).rows[0];
      assert.deepEqual(
        Object.keys(finalEvent.evidence).sort(),
        [
          "accountId",
          "categoryCodes",
          "classifierVersion",
          "createdAt",
          "decisionLevel",
          "expiresAt",
          "guardEpoch",
          "id",
          "policyVersion",
          "resourceRegistryVersion",
          "responseVersion",
          "retentionAnchorAt",
          "retentionPolicyVersion",
          "retentionScope",
          "ruleVersion",
          "stateRevision",
          "surfaceCode",
        ].sort(),
      );
      assert.equal(finalEvent.evidence.stateRevision, 2);
      assert.equal(finalEvent.evidence.guardEpoch, 2);
      assert.equal(finalEvent.evidence.classifierVersion, null);
      assert.equal(finalEvent.evidence.expiresAt, null);
      assert.deepEqual(finalEvent.payload, {});
      assert.deepEqual(finalEvent.epochs, { safety: "2" });
      assert.equal(finalEvent.outbox_ttl, true);
      for (const ordinary of [api, interactive]) {
        await assert.rejects(
          ordinary.query(`SELECT id FROM restricted_safety_event LIMIT 1`),
          { code: "42501" },
        );
        await assert.rejects(
          ordinary.query(
            `SELECT "irreversibleFingerprint" FROM restricted_safety_decision LIMIT 1`,
          ),
          { code: "42501" },
        );
      }
      await assert.rejects(
        safety.query(`SELECT id FROM app_important_matter LIMIT 1`),
        {
          code: "42501",
        },
      );
      await assert.rejects(
        eveningSafety.activate({ ...safetyInput, categoryCodes: ["UNKNOWN"] }),
        { message: "EVENING_SAFETY_CATEGORY_INVALID" },
      );
      await assert.rejects(
        eveningSafety.activate({
          ...safetyInput,
          irreversibleFingerprint: Buffer.alloc(31),
        }),
        { message: "EVENING_SAFETY_EVIDENCE_INVALID" },
      );

      const blockedAccountId = await createReadyDay(
        stores,
        apiAdapters.protectDevelopmentSubject,
        apiAdapters.DEVELOPMENT_SUBJECT_KEY_VERSION,
        2,
      );
      const blockedStart = await startGeneration(
        generation,
        blockedAccountId,
        2,
        "c008:blocked:start",
      );
      assert.equal(blockedStart.status, "ACCEPTED");
      if (blockedStart.status !== "ACCEPTED") {
        throw new Error("C008_BLOCKED_INTENT_MISSING");
      }
      const blockedIntentRef = blockedStart.value.intent_ref;
      const blockedEnvelope = await acceptedEnvelope(admin, blockedIntentRef);
      await claimIntent(queueStore, acceptedHandler, blockedEnvelope);
      const blockedOutcome = await runtime.executeIntent(blockedIntentRef, {
        hooks: {
          beforePublish: async () => {
            assert.equal(
              (
                await eveningSafety.activate({
                  ...safetyInput,
                  accountId: blockedAccountId,
                  now: new Date(baseNow.getTime() + 4_000),
                })
              ).status,
              "ACCEPTED",
            );
          },
        },
        now: () => new Date(baseNow.getTime() + 4_000),
      });
      assert.equal(blockedOutcome, "BLOCKED");
      const blockedFacts = (
        await admin.query(
          `SELECT state::text AS state,
                  (SELECT count(*)::int FROM app_published_daily_result
                    WHERE "generationIntentId"=$1) AS results
             FROM app_generation_intent WHERE id=$1`,
          [blockedIntentRef],
        )
      ).rows[0];
      assert.deepEqual(blockedFacts, { results: 0, state: "CANCELLED" });

      const deletionAccountId = await createReadyDay(
        stores,
        apiAdapters.protectDevelopmentSubject,
        apiAdapters.DEVELOPMENT_SUBJECT_KEY_VERSION,
        3,
      );
      const deletionStart = await startGeneration(
        generation,
        deletionAccountId,
        3,
        "c008:deletion:start",
      );
      assert.equal(deletionStart.status, "ACCEPTED");
      if (deletionStart.status !== "ACCEPTED") {
        throw new Error("C008_DELETION_INTENT_MISSING");
      }
      const deletionIntentRef = deletionStart.value.intent_ref;
      await claimIntent(
        queueStore,
        acceptedHandler,
        await acceptedEnvelope(admin, deletionIntentRef),
      );
      const deletionTaskRef = randomUUID();
      await admin.query(
        `INSERT INTO restricted_data_task
          (id,"accountId",kind,scope,"targetType","targetKey","activeSlot",
           state,revision,"confirmationVersion","requestedAt",
           "failureScopeCodes","retentionPolicyVersion","retentionAnchorAt")
         VALUES ($1,$2,'DELETE','DAY','DAY',$3,true,'QUEUED',1,
                 'confirmation-v1',$4,ARRAY[]::text[],
                 'retention-policy-v1',$4)`,
        [deletionTaskRef, deletionAccountId, productDate, baseNow],
      );
      const deletionOutcome = await runtime.executeIntent(deletionIntentRef, {
        hooks: {
          beforePublish: async () => {
            await deletion.query(
              `INSERT INTO restricted_deletion_guard
                (id,"accountId",scope,"targetKey",revision,"deletionEpoch",
                 "taskRef","semanticBlockedAt","retentionPolicyVersion",
                 "retentionAnchorAt")
               VALUES (gen_random_uuid(),$1,'DAY',$2,1,1,$3,$4,
                       'retention-policy-v1',$4)`,
              [
                deletionAccountId,
                productDate,
                deletionTaskRef,
                new Date(baseNow.getTime() + 5_000),
              ],
            );
          },
        },
        now: () => new Date(baseNow.getTime() + 5_000),
      });
      assert.equal(deletionOutcome, "BLOCKED");
      assert.equal(
        await generation
          .getToday({
            accountId: deletionAccountId,
            productDate,
          })
          .then(({ status }) => status),
        "STATE_PRECONDITION_FAILED",
      );
      assert.equal(
        await generation
          .getByDate({
            accountId: deletionAccountId,
            productDate,
          })
          .then(({ status }) => status),
        "STATE_PRECONDITION_FAILED",
      );
      assert.equal(
        await admin
          .query(
            `SELECT count(*)::int AS count FROM app_published_daily_result
              WHERE "generationIntentId"=$1`,
            [deletionIntentRef],
          )
          .then(({ rows }) => rows[0].count),
        0,
      );

      const deadlineAccountId = await createReadyDay(
        stores,
        apiAdapters.protectDevelopmentSubject,
        apiAdapters.DEVELOPMENT_SUBJECT_KEY_VERSION,
        5,
      );
      const deadlineStart = await startGeneration(
        generation,
        deadlineAccountId,
        5,
        "c008:deadline:start",
      );
      assert.equal(deadlineStart.status, "ACCEPTED");
      if (deadlineStart.status !== "ACCEPTED") {
        throw new Error("C008_DEADLINE_INTENT_MISSING");
      }
      const deadlineIntentRef = deadlineStart.value.intent_ref;
      await claimIntent(
        queueStore,
        acceptedHandler,
        await acceptedEnvelope(admin, deadlineIntentRef),
      );
      await admin.query("BEGIN");
      await admin.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1::text,$2::bigint))",
        [deadlineAccountId, 20_400],
      );
      const deadlineBase = new Date("2026-08-24T20:14:59.500Z").getTime();
      const deadlineWallStart = Date.now();
      const deadlineOutcome = runtime.executeIntent(deadlineIntentRef, {
        now: () => new Date(deadlineBase + (Date.now() - deadlineWallStart)),
      });
      await new Promise((resolve) => setTimeout(resolve, 700));
      await admin.query("COMMIT");
      assert.equal(await deadlineOutcome, "CANCELLED");
      assert.equal(
        await admin
          .query(
            `SELECT count(*)::int AS count FROM app_published_daily_result
              WHERE "generationIntentId"=$1`,
            [deadlineIntentRef],
          )
          .then(({ rows }) => rows[0].count),
        0,
      );

      const terminalAccountId = await createReadyDay(
        stores,
        apiAdapters.protectDevelopmentSubject,
        apiAdapters.DEVELOPMENT_SUBJECT_KEY_VERSION,
        4,
        "bad",
      );
      const terminalStart = await startGeneration(
        generation,
        terminalAccountId,
        4,
        "c008:terminal:start",
      );
      assert.equal(terminalStart.status, "ACCEPTED");
      if (terminalStart.status !== "ACCEPTED") {
        throw new Error("C008_TERMINAL_INTENT_MISSING");
      }
      await claimIntent(
        queueStore,
        acceptedHandler,
        await acceptedEnvelope(admin, terminalStart.value.intent_ref),
      );
      assert.equal(
        await runtime.executeIntent(terminalStart.value.intent_ref, {
          now: () => new Date(baseNow.getTime() + 6_000),
        }),
        "TERMINAL",
      );
      assert.equal(
        await generation
          .getToday({
            accountId: terminalAccountId,
            productDate,
          })
          .then(({ status }) => status),
        "GENERATION_FAILED_TERMINAL",
      );
      assert.equal(
        (
          await generation.getIntent({
            accountId: blockedAccountId,
            intentRef,
          })
        ).status,
        "NOT_FOUND",
      );

      await assert.rejects(
        api.query(
          `UPDATE app_generation_intent SET revision=revision+1 WHERE id=$1`,
          [intentRef],
        ),
        (error) => error?.code === "42501",
      );
      await assert.rejects(
        interactive.query(
          `UPDATE app_generation_intent SET state=state,revision=0 WHERE id=$1`,
          [intentRef],
        ),
        (error) =>
          error?.code === "23514" &&
          error.message.includes("C008_GENERATION_REVISION"),
      );
      const privileges = (
        await admin.query(
          `SELECT
             has_function_privilege('daily_energy_api',
               'daily_energy.resolve_generation_guard_snapshot(uuid,date,text)',
               'EXECUTE') AS api_guard,
             has_function_privilege('daily_energy_interactive',
               'daily_energy.resolve_generation_guard_snapshot(uuid,date,text)',
               'EXECUTE') AS interactive_guard,
             has_table_privilege('daily_energy_interactive',
               'daily_energy.restricted_safety_state','SELECT') AS direct_safety`,
        )
      ).rows[0];
      assert.deepEqual(privileges, {
        api_guard: true,
        direct_safety: false,
        interactive_guard: true,
      });

      const closingManifest =
        await import("../../packages/server-core/dist/modules/generation/public/index.js");
      const legacyOwner = await createReadyDay(
        stores,
        apiAdapters.protectDevelopmentSubject,
        apiAdapters.DEVELOPMENT_SUBJECT_KEY_VERSION,
        180,
      );
      const legacy = await startGeneration(
        generation,
        legacyOwner,
        180,
        "ai014-legacy",
      );
      assert.equal(legacy.status, "ACCEPTED");
      const manifest = closingManifest.DAILY_CLOSING_V2_GENERATION_MANIFEST;
      const activatedAt = new Date(baseNow.getTime() + 181_000);
      await admin.query(
        `INSERT INTO system_version_catalog_entry
          (id,"catalogType",version,"compatibilityPayload",fingerprint,state,"activatedAt","createdAt")
         VALUES (gen_random_uuid(),'GENERATION_MANIFEST',$1,$2::jsonb,decode($3,'hex'),'ACTIVE',$4,$4)`,
        [
          manifest.result_version,
          JSON.stringify(manifest),
          closingManifest.generationManifestFingerprintHex(manifest),
          activatedAt,
        ],
      );
      const newOwner = await createReadyDay(
        stores,
        apiAdapters.protectDevelopmentSubject,
        apiAdapters.DEVELOPMENT_SUBJECT_KEY_VERSION,
        182,
      );
      const revised = await startGeneration(
        generation,
        newOwner,
        182,
        "ai014-closing-v2",
      );
      assert.equal(revised.status, "ACCEPTED");
      const { DAILY_TEMPLATE_V2_CLOSINGS } =
        await import("../../packages/prompt-library/dist/index.js");
      const expectedClosing =
        DAILY_TEMPLATE_V2_CLOSINGS[
          new Date(productDate + "T00:00:00Z").getUTCDay()
        ];
      for (const [owner, intent, resultVersion, templateVersion] of [
        [legacyOwner, legacy.value.intent_ref, "daily-v1", "daily-template-v1"],
        [
          newOwner,
          revised.value.intent_ref,
          "daily-closing-v2",
          "daily-template-v2",
        ],
      ]) {
        await claimIntent(
          queueStore,
          acceptedHandler,
          await acceptedEnvelope(admin, intent),
        );
        const executionClock = {
          now: () => new Date(baseNow.getTime() + 183_000),
        };
        assert.equal(
          await runtime.executeIntent(intent, executionClock),
          "PUBLISHED",
        );
        const published = await generation.getToday({
          accountId: owner,
          productDate,
        });
        assert.equal(published.status, "FOUND");
        assert.equal(published.value.content.result_version, resultVersion);
        const provenance = await admin.query(
          `SELECT "provenancePayload"->>'template_version' AS version FROM app_published_daily_result WHERE id=$1`,
          [published.value.content.result_id],
        );
        assert.equal(provenance.rows[0].version, templateVersion);
        if (resultVersion === "daily-closing-v2") {
          assert.equal(published.value.content.closing, expectedClosing);
        }
        assert.equal(
          await runtime.executeIntent(intent, executionClock),
          "RETURN_EXISTING",
        );
        assert.deepEqual(
          await generation.getToday({ accountId: owner, productDate }),
          published,
        );
      }
    } finally {
      for (const resource of resources.reverse()) {
        if (typeof resource.close === "function") {
          await resource.close().catch(() => undefined);
        } else if (typeof resource.end === "function") {
          await resource.end().catch(() => undefined);
        }
      }
      await container.stop();
    }
  },
);
