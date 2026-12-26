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
const baseNow = new Date("2026-08-24T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60_000;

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

function sourceEnvelope(checkinRef, revision) {
  return {
    aggregateRef: checkinRef,
    aggregateRevision: revision,
    contract: "dailyenergy.job",
    eventId: randomUUID(),
    eventType: "CheckinCorrected",
    eventVersion: "v1",
    guardEpochs: { deletion: "0", safety: "0" },
    occurredAt: baseNow.toISOString(),
    queueVersion: 1,
  };
}

async function insertCheckin(admin, accountId, productDate, values) {
  const checkinRef = randomUUID();
  const commandRef = randomUUID();
  await admin.query("BEGIN");
  try {
    await admin.query(
      `INSERT INTO app_morning_checkin
        (id,"accountId","productDate","productDatePolicyVersion",revision,
         mood,energy,sleep,"firstSubmittedAt","updatedAt","sourceCommandRef",
         "retentionPolicyVersion","retentionScope","retentionAnchorAt")
       VALUES ($1,$2,$3::date,'product-date-v1',1,$4,$5,$6,$7,$7,$8,
               'retention-policy-v1','DAY',$7)`,
      [
        checkinRef,
        accountId,
        productDate,
        values.mood,
        values.energy,
        values.sleep,
        baseNow,
        commandRef,
      ],
    );
    await admin.query(
      `INSERT INTO app_morning_checkin_revision
        (id,"checkinId",revision,mood,energy,sleep,"commandRef",
         "retentionPolicyVersion","retentionScope","retentionAnchorAt")
       VALUES (gen_random_uuid(),$1,1,$2,$3,$4,$5,
               'retention-policy-v1','DAY',$6)`,
      [
        checkinRef,
        values.mood,
        values.energy,
        values.sleep,
        commandRef,
        baseNow,
      ],
    );
    await admin.query("SET CONSTRAINTS ALL IMMEDIATE");
    await admin.query("COMMIT");
    return checkinRef;
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

async function correctCheckin(admin, checkinRef, revision, values) {
  const commandRef = randomUUID();
  await admin.query("BEGIN");
  try {
    await admin.query(
      `UPDATE app_morning_checkin
          SET revision=$2,mood=$3,energy=$4,sleep=$5,"updatedAt"=$6
        WHERE id=$1 AND revision=$2-1`,
      [
        checkinRef,
        revision,
        values.mood,
        values.energy,
        values.sleep,
        new Date(baseNow.getTime() + revision * 1_000),
      ],
    );
    await admin.query(
      `INSERT INTO app_morning_checkin_revision
        (id,"checkinId",revision,mood,energy,sleep,"commandRef",
         "retentionPolicyVersion","retentionScope","retentionAnchorAt")
       VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,$6,
               'retention-policy-v1','DAY',$7)`,
      [
        checkinRef,
        revision,
        values.mood,
        values.energy,
        values.sleep,
        commandRef,
        baseNow,
      ],
    );
    await admin.query("SET CONSTRAINTS ALL IMMEDIATE");
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

/**
 * The inbox store runs `handle` inside the savepoint and reports the outcome; it
 * never calls `afterCommit`. The worker runtime is what calls it, so the test
 * drives the post-commit half explicitly, exactly as `bullmq-runtime` does.
 */
async function consume(queueStore, consumerCode, handler, envelope) {
  return queueStore.consumeInbox(consumerCode, envelope, (transaction) =>
    handler.handle(envelope, transaction),
  );
}

async function claimAndPublish(queueStore, dueHandler, envelope) {
  const claimed = await consume(
    queueStore,
    "background-weekly-summary",
    dueHandler,
    envelope,
  );
  assert.equal(claimed.outcomeCode, "WEEKLY_SUMMARY_CLAIMED");
  await dueHandler.afterCommit(envelope, claimed.outcomeCode);
}

test(
  "AI-011 real PostgreSQL Gateway publication, replay, staleness and guard races",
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
      const { Client } = loadPg();
      const admin = await connect(Client, adminUrl, "ai011-admin");
      resources.push(admin);

      const apiAdapters =
        await import("../../packages/server-adapters/dist/api/index.js");
      const backgroundAdapters =
        await import("../../packages/server-adapters/dist/worker-background/index.js");
      const { PostgresEveningSafetyStore } =
        await import("../../packages/server-adapters/dist/api-restricted/index.js");
      const { safetyBeforeWeeklyDispatch, safetyDuringWeeklyPrimary } =
        await import("../ai-evaluation/synthetic-cases.mjs");
      const testingAdapters =
        await import("../../packages/server-adapters/dist/testing/index.js");
      const auth = await apiAdapters.PostgresAuthStore.connect({
        applicationName: "ai011-auth",
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const consent = await apiAdapters.PostgresConsentProfileStore.connect({
        applicationName: "ai011-consent",
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const weekly = await apiAdapters.PostgresWeeklyStore.connect({
        applicationName: "ai011-weekly-query",
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const queueStore = await testingAdapters.PostgresQueueStore.connect({
        applicationName: "ai011-background-queue",
        connectionString: loginUrls.background,
        expectedDatabaseRole: "daily_energy_background",
        profile: "worker-background",
      });
      const gateway =
        await backgroundAdapters.PostgresWeeklyGatewayRuntime.connect({
          applicationName: "ai011-weekly-gateway",
          connectionString: loginUrls.background,
          expectedDatabaseRole: "daily_energy_background",
        });
      resources.push(auth, consent, weekly, queueStore, gateway);

      const session = await auth.establishSession({
        identity: {
          keyVersion: "synthetic-key-v1",
          providerCode: "WECHAT_MINIAPP",
          subjectCiphertext: bytes("ai011-identity"),
          subjectLookupToken: bytes("ai011-lookup"),
        },
        newAccount: {
          ownerScopeToken: bytes("ai011-owner"),
          stableSubjectCiphertext: bytes("ai011-subject"),
          stableSubjectKeyVersion: "synthetic-key-v1",
        },
        now: baseNow,
        session: {
          expiresAt: new Date(baseNow.getTime() + 30 * DAY_MS),
          issuedAt: baseNow,
          tokenHash: bytes("ai011-session"),
        },
      });
      assert.equal(session.status, "ACTIVE");
      const accountId = session.session.accountId;
      assert.equal(
        (
          await consent.acceptConsent({
            accountId,
            commandRef: "ai011-consent-0001",
            normalizedPayloadFingerprint: bytes("ai011-consent"),
            noticeVersion: "necessary-consent-v1",
            now: new Date(baseNow.getTime() + 1),
          })
        ).status,
        "ACCEPTED",
      );
      assert.equal(
        (
          await consent.completeOnboarding({
            accountId,
            commandRef: "ai011-onboarding-0001",
            expressionStyle: "BALANCED",
            normalizedPayloadFingerprint: bytes("ai011-onboarding"),
            now: new Date(baseNow.getTime() + 2),
          })
        ).status,
        "ACCEPTED",
      );

      await insertCheckin(admin, accountId, "2026-08-22", {
        energy: "LOW",
        mood: "LOW",
        sleep: "LOW",
      });
      await insertCheckin(admin, accountId, "2026-08-23", {
        energy: "STEADY",
        mood: "STEADY",
        sleep: "OKAY",
      });
      const currentCheckin = await insertCheckin(
        admin,
        accountId,
        "2026-08-24",
        { energy: "HIGH", mood: "GOOD", sleep: "GOOD" },
      );

      const handlers = backgroundAdapters.createWeeklyHandlers(gateway);
      const sourceHandler = handlers.find(
        (handler) => handler.eventType === "CheckinCorrected",
      );
      const dueHandler = handlers.find(
        (handler) => handler.eventType === "WeeklySummaryDue",
      );
      assert.ok(sourceHandler);
      assert.ok(dueHandler);
      assert.equal(typeof dueHandler.afterCommit, "function");

      const firstSource = sourceEnvelope(currentCheckin, 1);
      assert.equal(
        (
          await consume(
            queueStore,
            "background-projection",
            sourceHandler,
            firstSource,
          )
        ).outcomeCode,
        "WEEKLY_SUMMARY_QUEUED",
      );
      const firstIntent = (
        await admin.query(
          `SELECT id,"summaryVersion",state FROM app_weekly_summary_intent`,
        )
      ).rows[0];
      assert.equal(firstIntent.state, "RUNNING");
      assert.equal(firstIntent.summaryVersion, "weekly-template-v2");

      const firstDue = (await queueStore.listWeeklyDue(10))[0];
      assert.equal(firstDue.eventId, firstDue.aggregateRef);
      assert.equal(firstDue.aggregateRef, firstIntent.id);

      // The inbox transaction only claims. Nothing is published until the
      // Gateway runtime runs, and the claim leaves no summary behind.
      assert.equal(
        (
          await consume(
            queueStore,
            "background-weekly-summary",
            dueHandler,
            firstDue,
          )
        ).outcomeCode,
        "WEEKLY_SUMMARY_CLAIMED",
      );
      const claimed = await weekly.get({
        accountId,
        endProductDate: "2026-08-24",
      });
      assert.equal(claimed.status, "FOUND");
      assert.equal(claimed.value.summary_status, "GENERATING");
      assert.equal(
        (
          await admin.query(
            `SELECT count(*)::int AS count
               FROM app_published_weekly_summary_revision`,
          )
        ).rows[0].count,
        0,
      );

      const gatewayStartedNotBefore = Date.now();
      await dueHandler.afterCommit(firstDue, "WEEKLY_SUMMARY_CLAIMED");
      const gatewayFinishedNotAfter = Date.now();
      const available = await weekly.get({
        accountId,
        endProductDate: "2026-08-24",
      });
      assert.equal(available.status, "FOUND");
      assert.equal(available.value.summary_status, "AVAILABLE");
      assert.equal(available.value.summary.revision, 1);
      assert.equal(
        typeof available.value.summary.summary_id,
        "string",
        "the routed candidate is published as the current client summary",
      );

      const firstAudit = (
        await admin.query(
          `SELECT revision."summaryVersion",
                  revision."provenancePayload"->>'template_version'
                    AS "provenanceTemplateVersion",
                  revision."provenancePayload"->>'generation_mode'
                    AS "generationMode",
                  revision."expressionCorePayload"->>'summary_id'
                    AS "coreSummaryId",
                  invocation.id AS "invocationId",
                  invocation.workload::text AS workload,
                  invocation."generationIntentId",
                  invocation."weeklySummaryIntentId",
                  invocation."templateVersion",
                  invocation."schemaVersion",
                  invocation."promptPackageVersion",
                  invocation."routeManifestVersion",
                  invocation."publishGuardSnapshot",
                  invocation."retentionScope"::text AS "retentionScope",
                  octet_length(invocation."planFingerprint") AS "planFingerprintBytes",
                  octet_length(invocation."routeFingerprint") AS "routeFingerprintBytes",
                  invocation."deadlineAt",
                  (EXTRACT(EPOCH FROM (invocation."expiresAt"-invocation."createdAt"))
                    *1000)::numeric(20,0)::text AS "retentionWindowMs"
             FROM app_published_weekly_summary_revision revision
             JOIN runtime_gateway_invocation invocation
               ON invocation."weeklySummaryIntentId"=revision."summaryIntentId"
            WHERE revision.revision=1`,
        )
      ).rows[0];
      assert.equal(firstAudit.summaryVersion, "weekly-template-v2");
      assert.equal(firstAudit.provenanceTemplateVersion, "weekly-template-v2");
      assert.equal(firstAudit.generationMode, "CONTROLLED_TEMPLATE");
      assert.equal(firstAudit.workload, "WEEKLY");
      assert.equal(firstAudit.generationIntentId, null);
      assert.equal(firstAudit.weeklySummaryIntentId, firstIntent.id);
      assert.equal(firstAudit.templateVersion, "weekly-template-v2");
      assert.equal(firstAudit.schemaVersion, "1.0.0");
      assert.equal(firstAudit.routeManifestVersion, "route-ai011-v1");
      assert.deepEqual(firstAudit.publishGuardSnapshot, {
        deletion: "0",
        safety: "0",
      });
      assert.equal(firstAudit.retentionScope, "RUNTIME");
      assert.equal(firstAudit.planFingerprintBytes, 32);
      assert.equal(firstAudit.routeFingerprintBytes, 32);
      // The Gateway freezes its deadline on the Node clock; PostgreSQL timestamps
      // publication and retention independently.
      const gatewayAcceptedAt = firstAudit.deadlineAt.getTime() - 20_000;
      assert.ok(gatewayAcceptedAt >= gatewayStartedNotBefore);
      assert.ok(gatewayAcceptedAt <= gatewayFinishedNotAfter);
      assert.equal(firstAudit.retentionWindowMs, String(30 * DAY_MS));

      // Provider egress is structurally absent: one invocation, no attempt and
      // therefore no candidate, which is the only place a provider call lands.
      assert.deepEqual(
        (
          await admin.query(
            `SELECT
               (SELECT count(*)::int FROM runtime_gateway_invocation)
                 AS invocations,
               (SELECT count(*)::int FROM runtime_gateway_attempt) AS attempts,
               (SELECT count(*)::int FROM runtime_gateway_candidate)
                 AS candidates,
               (SELECT count(*)::int FROM runtime_gateway_attempt
                 WHERE "invocationId"=(
                   SELECT id FROM runtime_gateway_invocation LIMIT 1
                 )) AS "attemptsOnInvocation"`,
          )
        ).rows[0],
        {
          attempts: 0,
          attemptsOnInvocation: 0,
          candidates: 0,
          invocations: 1,
        },
      );

      // Crash recovery: after a restart the worker redelivers the same event and
      // `afterCommit` runs again on the stored claim. The inbox returns the
      // recorded outcome instead of running the handler, and nothing is
      // published twice.
      await dueHandler.afterCommit(firstDue, "WEEKLY_SUMMARY_CLAIMED");
      const replay = await consume(
        queueStore,
        "background-weekly-summary",
        dueHandler,
        firstDue,
      );
      assert.equal(replay.duplicate, true);
      assert.equal(replay.outcomeCode, "WEEKLY_SUMMARY_CLAIMED");
      // A second event id naming the same intent settles against the published
      // summary rather than producing another revision.
      assert.equal(
        (
          await consume(queueStore, "background-weekly-summary", dueHandler, {
            ...firstDue,
            eventId: randomUUID(),
          })
        ).outcomeCode,
        "WEEKLY_SUMMARY_EXISTS",
      );
      assert.deepEqual(
        (
          await admin.query(
            `SELECT
               (SELECT count(*)::int
                  FROM app_published_weekly_summary_revision) AS summaries,
               (SELECT count(*)::int FROM runtime_gateway_invocation)
                 AS invocations,
               (SELECT state::text FROM app_weekly_summary_intent
                 WHERE id=$1::uuid) AS "intentState"`,
            [firstIntent.id],
          )
        ).rows[0],
        { intentState: "SUCCEEDED", invocations: 1, summaries: 1 },
      );

      // A correction that lands between the claim and the Gateway call wins: the
      // runtime discards the superseded candidate instead of publishing it.
      await correctCheckin(admin, currentCheckin, 2, {
        energy: "STEADY",
        mood: "STEADY",
        sleep: "OKAY",
      });
      assert.equal(
        (
          await consume(
            queueStore,
            "background-projection",
            sourceHandler,
            sourceEnvelope(currentCheckin, 2),
          )
        ).outcomeCode,
        "WEEKLY_SUMMARY_QUEUED",
      );
      const secondDue = (await queueStore.listWeeklyDue(10))[0];
      assert.notEqual(secondDue.aggregateRef, firstIntent.id);
      assert.equal(
        (
          await consume(
            queueStore,
            "background-weekly-summary",
            dueHandler,
            secondDue,
          )
        ).outcomeCode,
        "WEEKLY_SUMMARY_CLAIMED",
      );

      await correctCheckin(admin, currentCheckin, 3, {
        energy: "LOW",
        mood: "LOW",
        sleep: "LOW",
      });
      assert.equal(
        (
          await consume(
            queueStore,
            "background-projection",
            sourceHandler,
            sourceEnvelope(currentCheckin, 3),
          )
        ).outcomeCode,
        "WEEKLY_SUMMARY_QUEUED",
      );
      const thirdDue = (await queueStore.listWeeklyDue(10))[0];
      assert.notEqual(thirdDue.aggregateRef, secondDue.aggregateRef);

      await dueHandler.afterCommit(secondDue, "WEEKLY_SUMMARY_CLAIMED");
      assert.deepEqual(
        (
          await admin.query(
            `SELECT state::text AS state,"terminalReasonCode"
               FROM app_weekly_summary_intent WHERE id=$1::uuid`,
            [secondDue.aggregateRef],
          )
        ).rows[0],
        { state: "CANCELLED", terminalReasonCode: "WEEKLY_SOURCE_STALE" },
      );
      assert.equal(
        (
          await admin.query(
            `SELECT count(*)::int AS count
               FROM app_published_weekly_summary_revision`,
          )
        ).rows[0].count,
        1,
      );
      assert.equal(
        (
          await admin.query(
            `SELECT count(*)::int AS count FROM runtime_gateway_invocation`,
          )
        ).rows[0].count,
        1,
      );

      await claimAndPublish(queueStore, dueHandler, thirdDue);
      const revised = await weekly.get({
        accountId,
        endProductDate: "2026-08-24",
      });
      assert.equal(revised.status, "FOUND");
      assert.equal(revised.value.summary_status, "AVAILABLE");
      assert.equal(revised.value.summary.revision, 2);
      assert.equal(
        (
          await admin.query(
            `SELECT "summaryVersion"
               FROM app_published_weekly_summary_revision
              WHERE revision=2`,
          )
        ).rows[0].summaryVersion,
        "weekly-template-v2",
      );

      // G12-F05 / P13-W17: when no expression path can be produced the summary
      // is FAILED, yet the seven slots, metrics and counts stay readable. A frozen
      // plan that no longer parses is the one failure the runtime cannot recover
      // from, so it must settle the intent instead of leaving it RUNNING.
      await correctCheckin(admin, currentCheckin, 4, {
        energy: "HIGH",
        mood: "GOOD",
        sleep: "GOOD",
      });
      assert.equal(
        (
          await consume(
            queueStore,
            "background-projection",
            sourceHandler,
            sourceEnvelope(currentCheckin, 4),
          )
        ).outcomeCode,
        "WEEKLY_SUMMARY_QUEUED",
      );
      const failedDue = (await queueStore.listWeeklyDue(10))[0];
      await admin.query(
        `UPDATE app_weekly_source_snapshot SET "expressionPlanPayload"='{}'::jsonb
          WHERE "sourceFingerprint"=(
            SELECT "sourceFingerprint" FROM app_weekly_summary_intent
             WHERE id=$1::uuid)`,
        [failedDue.aggregateRef],
      );
      assert.equal(
        (
          await consume(
            queueStore,
            "background-weekly-summary",
            dueHandler,
            failedDue,
          )
        ).outcomeCode,
        "WEEKLY_SUMMARY_INTENT_TERMINAL",
      );
      await dueHandler.afterCommit(failedDue, "WEEKLY_SUMMARY_INTENT_TERMINAL");
      assert.deepEqual(
        (
          await admin.query(
            `SELECT state::text AS state,"terminalReasonCode"
               FROM app_weekly_summary_intent WHERE id=$1::uuid`,
            [failedDue.aggregateRef],
          )
        ).rows[0],
        {
          state: "TERMINAL_FAILED",
          terminalReasonCode: "TERMINAL_WEEKLY_CONTRACT_INVALID",
        },
      );
      const failedView = await weekly.get({
        accountId,
        endProductDate: "2026-08-24",
      });
      assert.equal(failedView.status, "FOUND");
      assert.equal(failedView.value.summary_status, "FAILED");
      assert.equal(failedView.value.summary, undefined);
      assert.equal(failedView.value.days.length, 7);
      assert.equal(failedView.value.metrics.length, 4);
      assert.equal(failedView.value.coverage.real_state_day_count, 3);
      assert.equal(failedView.value.coverage.missing_dates.length, 4);
      assert.doesNotMatch(
        JSON.stringify(failedView.value),
        /TERMINAL_|CONTRACT_INVALID|expressionPlan/u,
      );

      // S15-R02: TX-05 wins while the in-memory primary response is held.
      await correctCheckin(admin, currentCheckin, 5, {
        energy: "HIGH",
        mood: "GOOD",
        sleep: "GOOD",
      });
      assert.equal(
        (
          await consume(
            queueStore,
            "background-projection",
            sourceHandler,
            sourceEnvelope(currentCheckin, 5),
          )
        ).outcomeCode,
        "WEEKLY_SUMMARY_QUEUED",
      );
      const fourthDue = (await queueStore.listWeeklyDue(10))[0];
      assert.equal(
        (
          await consume(
            queueStore,
            "background-weekly-summary",
            dueHandler,
            fourthDue,
          )
        ).outcomeCode,
        "WEEKLY_SUMMARY_CLAIMED",
      );
      const guardClient = await connect(
        Client,
        loginUrls.background,
        "ai014-safety-guard",
      );
      resources.push(guardClient);
      const safety = await PostgresEveningSafetyStore.connect({
        applicationName: "ai014-safety-tx05",
        connectionString: loginUrls.safety,
        expectedDatabaseRole: "daily_energy_safety",
      });
      resources.push(safety);
      const frozenPlan = (
        await admin.query(
          `SELECT snapshot."aggregateFactsPayload" AS aggregate,
                  snapshot."expressionPlanPayload" AS plan
             FROM app_weekly_summary_intent intent
             JOIN app_weekly_source_snapshot snapshot
               ON snapshot."windowId"=intent."windowId"
              AND snapshot."sourceFingerprint"=intent."sourceFingerprint"
            WHERE intent.id=$1::uuid AND intent.state='RUNNING'`,
          [fourthDue.aggregateRef],
        )
      ).rows[0];
      assert.ok(frozenPlan, "S15-R02_FROZEN_PLAN_REQUIRED");
      const readGuard = async () =>
        (
          await guardClient.query(
            `SELECT daily_energy.resolve_c013_weekly_guard(
               $1::uuid,$2::date,'necessary-consent-v1'
             ) AS snapshot`,
            [accountId, "2026-08-24"],
          )
        ).rows[0].snapshot;
      const activation = {
        accountId,
        categoryCodes: ["MEDICAL_EMERGENCY"],
        commandRef: "ai014-inflight-safety",
        irreversibleFingerprint: bytes("ai014-inflight-safety:decision"),
        now: new Date(baseNow.getTime() + 20_000),
        policyVersion: "safety-input-policy-v1",
        ruleVersion: "synthetic-rules-v1",
        surfaceCode: "EVE-001",
      };
      assert.equal(
        await safetyDuringWeeklyPrimary({
          frozenPlan,
          ownerIntentRef: fourthDue.aggregateRef,
          readGuard,
          async activate() {
            const result = await safety.activate(activation);
            assert.equal(result.status, "ACCEPTED");
            assert.equal(result.view.state, "ACTIVE");
          },
        }),
        true,
        "S15-R02_EPOCH_CANCELLED_INFLIGHT",
      );
      assert.equal(
        await safetyBeforeWeeklyDispatch({
          frozenPlan,
          ownerIntentRef: fourthDue.aggregateRef,
          readGuard,
        }),
        true,
        "S15-R01_OVERLAY_BLOCKED_ALL_ORDINARY_PATHS",
      );
      assert.equal((await safety.activate(activation)).status, "DUPLICATE");
      assert.deepEqual(
        (
          await admin.query(
            `SELECT intent.state::text AS state,intent."terminalReasonCode",
                    safety.revision,safety."guardEpoch"::text AS epoch
               FROM app_weekly_summary_intent intent
               JOIN app_weekly_window weekly_window ON weekly_window.id=intent."windowId"
               JOIN restricted_safety_state safety ON safety."accountId"=weekly_window."accountId"
              WHERE intent.id=$1::uuid`,
            [fourthDue.aggregateRef],
          )
        ).rows[0],
        {
          state: "CANCELLED",
          terminalReasonCode: "SAFETY_OVERLAY_ACTIVE",
          revision: 1,
          epoch: "1",
        },
      );
      await dueHandler.afterCommit(fourthDue, "WEEKLY_SUMMARY_CLAIMED");
      // The safety overlay is a guard failure, so the client view refuses at the
      // guard instead of returning a projection of blocked content.
      const afterOverlay = await weekly.get({
        accountId,
        endProductDate: "2026-08-24",
      });
      assert.equal(afterOverlay.status, "SAFETY_BLOCKED");

      assert.deepEqual(
        (
          await admin.query(
            `SELECT
               (SELECT count(*)::int
                  FROM app_published_weekly_summary_revision) AS summaries,
               (SELECT count(*)::int FROM runtime_gateway_invocation)
                 AS invocations,
               (SELECT count(*)::int FROM runtime_gateway_attempt) AS attempts,
               (SELECT count(*)::int FROM app_weekly_summary_intent
                 WHERE state='SUCCEEDED') AS succeeded,
               (SELECT count(*)::int FROM app_weekly_summary_intent
                 WHERE state='CANCELLED') AS cancelled,
               (SELECT count(*)::int FROM app_weekly_summary_intent
                 WHERE state='TERMINAL_FAILED') AS failed,
               (SELECT count(*)::int FROM app_weekly_window
                 WHERE "currentSummaryRef" IS NOT NULL) AS "currentPointers"`,
          )
        ).rows[0],
        {
          attempts: 0,
          cancelled: 2,
          // The unparseable plan settled as TERMINAL_FAILED and never reached a
          // provider, an attempt or a published revision.
          failed: 1,
          // The fifth source revision cleared the window pointer, so the last
          // published revision is retained as history but is no longer current.
          currentPointers: 0,
          invocations: 2,
          succeeded: 2,
          summaries: 2,
        },
      );
    } finally {
      await Promise.all(
        resources
          .reverse()
          .map((resource) =>
            typeof resource.close === "function"
              ? resource.close().catch(() => undefined)
              : typeof resource.end === "function"
                ? resource.end().catch(() => undefined)
                : Promise.resolve(),
          ),
      );
      await container.stop();
    }
  },
);
