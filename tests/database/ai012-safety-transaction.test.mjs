import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import test from "node:test";

import {
  POSTGRES_IMAGE,
  bootstrapTestDatabase,
  loadPg,
  loadTestcontainers,
  runNode,
} from "./container-harness.mjs";

const then = new Date("2026-08-24T02:00:00.000Z");
const hour = 3_600_000;
const day = 24 * hour;
const integrationEnabled = process.env.DATABASE_INTEGRATION === "1";

async function seedAccount(admin) {
  const id = randomUUID();
  const token = randomBytes(32);
  await admin.query(
    `INSERT INTO daily_energy.app_user_account
      (id,"ownerScopeToken","stableSubjectCiphertext","stableSubjectKeyVersion",
       "lastActiveUseAt","inactivityDeletionDueAt","updatedAt","retentionPolicyVersion","retentionAnchorAt")
     VALUES ($1,$2,$3,'synthetic-v1',$4,$5,$4,'retention-policy-v1',$4)`,
    [id, token, randomBytes(32), then, new Date(then.getTime() + 365 * day)],
  );
  return { id, token };
}

async function seedOrdinaryWork(admin, accountId) {
  const windowId = randomUUID();
  const notificationId = randomUUID();
  const weeklyId = randomUUID();
  const fingerprint = randomBytes(32);
  await admin.query(
    `INSERT INTO daily_energy.app_weekly_window
      (id,"accountId","endProductDate","windowRuleVersion","currentSourceFingerprint",
       "createdAt","updatedAt","retentionPolicyVersion","retentionAnchorAt")
     VALUES ($1,$2,'2026-08-24','window-v1',$3,$4,$4,'retention-policy-v1',$4)`,
    [windowId, accountId, fingerprint, then],
  );
  await admin.query(
    `INSERT INTO daily_energy.app_weekly_summary_intent
      (id,"windowId","sourceFingerprint",state,"summaryVersion","createdAt","updatedAt",
       "retentionPolicyVersion","retentionAnchorAt")
     VALUES ($1,$2,$3,'RUNNING','weekly-template-v2',$4,$4,'retention-policy-v1',$4)`,
    [weeklyId, windowId, fingerprint, then],
  );
  await admin.query(
    `INSERT INTO daily_energy.app_notification_intent
      (id,"accountId","notificationType","semanticKey","plannedWindow","ruleVersion",
       "scheduledAt","createdAt","updatedAt","retentionPolicyVersion","retentionAnchorAt")
     VALUES ($1,$2,'SYNTHETIC',$3,'SYNTHETIC','synthetic-v1',$4,$4,$4,'retention-policy-v1',$4)`,
    [notificationId, accountId, randomBytes(32), then],
  );
  return { notificationId, weeklyId };
}

async function evidenceCounts(admin, accountId) {
  const { rows } = await admin.query(
    `SELECT state.state::text, state.revision, state."guardEpoch"::text AS epoch,
            (SELECT count(*)::int FROM daily_energy.restricted_safety_event
              WHERE "accountId"=$1) AS events,
            (SELECT count(*)::int FROM daily_energy.restricted_safety_decision
              WHERE "accountId"=$1) AS decisions,
            (SELECT count(*)::int FROM daily_energy.restricted_safety_response_plan
              WHERE "accountId"=$1) AS plans
       FROM daily_energy.restricted_safety_state state WHERE state."accountId"=$1`,
    [accountId],
  );
  return rows[0];
}

test(
  "AI-012 restricted PostgreSQL safety suppression and retention lifecycle",
  { skip: !integrationEnabled },
  async (t) => {
    const { PostgreSqlContainer } = await loadTestcontainers();
    const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
    const resources = [];
    try {
      const adminUrl = container.getConnectionUri();
      const urls = await bootstrapTestDatabase(adminUrl);
      await runNode("tooling/database/migrate.mjs", {
        DATABASE_URL: urls.migration,
        PRISMA_BIN: path.resolve(
          "node_modules/.bin",
          process.platform === "win32" ? "prisma.CMD" : "prisma",
        ),
      });
      const { Client } = loadPg();
      const admin = new Client({ connectionString: adminUrl });
      const api = new Client({ connectionString: urls.api });
      const background = new Client({ connectionString: urls.background });
      for (const client of [admin, api, background]) {
        await client.connect();
        resources.push(() => client.end());
      }

      const { PostgresEveningSafetyStore } =
        await import("../../packages/server-adapters/dist/api-restricted/index.js");
      const { PostgresQueueStore } =
        await import("../../packages/server-adapters/dist/testing/index.js");
      const { createWorkerBackgroundHandlers } =
        await import("../../packages/server-adapters/dist/worker-background/index.js");
      const { createDataTaskHandlers } =
        await import("../../packages/server-adapters/dist/worker-restricted/index.js");
      const safety = await PostgresEveningSafetyStore.connect({
        applicationName: "ai012-activation",
        connectionString: urls.safety,
        expectedDatabaseRole: "daily_energy_safety",
      });
      resources.push(() => safety.close());
      const backgroundQueue = await PostgresQueueStore.connect({
        applicationName: "ai012-suppression",
        connectionString: urls.background,
        expectedDatabaseRole: "daily_energy_background",
        profile: "worker-background",
      });
      resources.push(() => backgroundQueue.close());
      const restrictedQueue = await PostgresQueueStore.connect({
        applicationName: "ai012-retention",
        connectionString: urls.deletion,
        expectedDatabaseRole: "daily_energy_deletion",
        profile: "worker-restricted",
      });
      resources.push(() => restrictedQueue.close());

      const owner = await seedAccount(admin);
      const work = await seedOrdinaryWork(admin, owner.id);
      const activatedAt = new Date(then.getTime() + hour);
      const activation = {
        accountId: owner.id,
        categoryCodes: ["MEDICAL_EMERGENCY"],
        commandRef: "synthetic-safety-001",
        irreversibleFingerprint: randomBytes(32),
        now: activatedAt,
        policyVersion: "safety-input-policy-v1",
        ruleVersion: "synthetic-rules-v1",
        surfaceCode: "EVE-001",
      };
      const generic = await safety.activate(activation);
      assert.equal(generic.status, "ACCEPTED");
      assert.equal(
        generic.view.response_bundle_version,
        "safety-response-generic-zh-cn-v2",
      );
      assert.deepEqual(await safety.activate(activation), {
        status: "DUPLICATE",
        view: generic.view,
      });
      const {
        rows: [suppressed],
      } = await admin.query(
        `SELECT weekly.state::text AS weekly,weekly."terminalReasonCode" AS reason,
                notification.state::text AS notification,notification."terminalAt" AS terminal,
                notification."expiresAt" AS "notificationExpiry"
           FROM daily_energy.app_weekly_summary_intent weekly,
                daily_energy.app_notification_intent notification
          WHERE weekly.id=$1 AND notification.id=$2`,
        [work.weeklyId, work.notificationId],
      );
      assert.deepEqual(suppressed, {
        weekly: "CANCELLED",
        reason: "SAFETY_OVERLAY_ACTIVE",
        notification: "SUPPRESSED",
        terminal: activatedAt,
        notificationExpiry: new Date(activatedAt.getTime() + 35 * day),
      });

      const {
        rows: [state],
      } = await admin.query(
        `SELECT id FROM daily_energy.restricted_safety_state WHERE "accountId"=$1`,
        [owner.id],
      );
      const {
        rows: [outbox],
      } = await admin.query(
        `SELECT id,"aggregateRevision","guardEpochs","createdAt"
           FROM daily_energy.runtime_outbox_event WHERE "aggregateRef"=$1 AND "eventType"='SafetyActivated'`,
        [state.id],
      );
      const envelope = {
        contract: "dailyenergy.job",
        queueVersion: 1,
        eventVersion: "v1",
        eventType: "SafetyActivated",
        eventId: outbox.id,
        aggregateRef: state.id,
        aggregateRevision: outbox.aggregateRevision,
        guardEpochs: outbox.guardEpochs,
        occurredAt: outbox.createdAt.toISOString(),
      };
      const suppress = createWorkerBackgroundHandlers().find(
        ({ eventType }) => eventType === envelope.eventType,
      );
      assert.ok(suppress);
      const consumeSuppression = () =>
        backgroundQueue.consumeInbox(
          "background-suppression",
          envelope,
          (transaction) => suppress.handle(envelope, transaction),
        );
      assert.equal(
        (await consumeSuppression()).outcomeCode,
        "SAFETY_WORK_SUPPRESSED",
      );
      assert.equal((await consumeSuppression()).duplicate, true);
      await assert.rejects(
        api.query(
          `SELECT daily_energy.execute_ai012_safety_suppression($1,1)`,
          [state.id],
        ),
        { code: "42501" },
      );
      await assert.rejects(
        background.query(
          `SELECT daily_energy.execute_ai012_safety_retention($1,now())`,
          [state.id],
        ),
        { code: "42501" },
      );
      await assert.rejects(
        background.query(
          `DELETE FROM daily_energy.system_safety_resource_entry WHERE false`,
        ),
        { code: "42501" },
      );
      await assert.rejects(
        api.query(
          `SELECT id FROM daily_energy.system_safety_resource_entry LIMIT 1`,
        ),
        { code: "42501" },
      );

      const clearedAt = new Date(activatedAt.getTime() + day);
      await admin.query(
        `UPDATE daily_energy.restricted_safety_state SET state='RECOVERY_PENDING',revision=2,"updatedAt"=$2
         WHERE id=$1`,
        [state.id, new Date(clearedAt.getTime() - 1)],
      );
      assert.equal(
        (
          await restrictedQueue.listDataTasksDue(
            10,
            new Date(clearedAt.getTime() + 60 * day),
          )
        ).length,
        0,
      );
      // Only the database transition is exercised here. The user recovery
      // command, authentication and expected-revision contract are AI-013.
      await admin.query(
        `UPDATE daily_energy.restricted_safety_state SET state='CLEAR',revision=3,"guardEpoch"=2,
          "latestEventRef"=NULL,"responsePlanRef"=NULL,"updatedAt"=$2 WHERE id=$1`,
        [state.id, clearedAt],
      );
      const expiry = new Date(clearedAt.getTime() + 30 * day);
      assert.deepEqual(
        await restrictedQueue.listDataTasksDue(
          10,
          new Date(expiry.getTime() - 1),
        ),
        [],
      );
      assert.equal(
        (
          await safety.activate({
            ...activation,
            commandRef: "synthetic-safety-002",
            now: new Date(clearedAt.getTime() + hour),
          })
        ).status,
        "ACCEPTED",
      );
      const [due] = await restrictedQueue.listDataTasksDue(10, expiry);
      assert.equal(due.eventType, "SafetyRetentionDue");
      assert.equal(due.occurredAt, expiry.toISOString());
      assert.deepEqual(due.guardEpochs, {});

      const holdRef = randomUUID();
      const releaseAt = new Date(expiry.getTime() + hour);
      await admin.query(
        `INSERT INTO daily_energy.restricted_legal_hold
          (id,"holdRef","blindedSubjectToken","scopeCode","dataCategoryCodes","legalBasisRef",
           "approvalRef","startedAt","reviewDueAt","endsAt","retentionPolicyVersion","retentionAnchorAt","expiresAt")
         VALUES (gen_random_uuid(),$1,$2,'ACCOUNT',ARRAY['ACCOUNT'],'synthetic-basis',
          'synthetic-approval',$3,$4,$4,'retention-policy-v1',$3,$4::timestamptz+interval '72 hours')`,
        [holdRef, owner.token, expiry, releaseAt],
      );
      const consumeRetention = (job, now) => {
        const handler = createDataTaskHandlers(() => now).find(
          ({ eventType }) => eventType === job.eventType,
        );
        assert.ok(handler);
        return restrictedQueue.consumeInbox(
          "restricted-safety-retention",
          job,
          (transaction) => handler.handle(job, transaction),
        );
      };
      assert.deepEqual(await restrictedQueue.listDataTasksDue(10, expiry), []);
      assert.equal(
        (await consumeRetention(due, expiry)).outcomeCode,
        "SAFETY_RETENTION_HELD",
      );
      assert.deepEqual(await evidenceCounts(admin, owner.id), {
        state: "ACTIVE",
        revision: 4,
        epoch: "3",
        events: 2,
        decisions: 2,
        plans: 2,
      });
      const [rediscovered] = await restrictedQueue.listDataTasksDue(
        10,
        releaseAt,
      );
      assert.notEqual(rediscovered.eventId, due.eventId);
      assert.equal(
        (await consumeRetention(rediscovered, releaseAt)).outcomeCode,
        "SAFETY_RETENTION_PROCESSED",
      );
      assert.equal(
        (await consumeRetention(rediscovered, releaseAt)).duplicate,
        true,
      );
      assert.deepEqual(await evidenceCounts(admin, owner.id), {
        state: "ACTIVE",
        revision: 4,
        epoch: "3",
        events: 1,
        decisions: 1,
        plans: 1,
      });
      assert.deepEqual(
        await restrictedQueue.listDataTasksDue(10, releaseAt),
        [],
      );

      await t.test(
        "AI-013 fixed plan replay and generic fallback",
        async () => {
          const resourceId = randomUUID();
          const resource = {
            categories: ["MEDICAL_EMERGENCY"],
            contact_method: "SYSTEM_ACTION",
            contact_value: "SYNTHETIC_ACTION",
            display_name: "合成医疗资源",
            emergency_priority: 1,
            kind: "MEDICAL_EMERGENCY",
            review_due_at: new Date(activatedAt.getTime() + hour).toISOString(),
            reviewed_at: then.toISOString(),
            rollback_registry_version: "synthetic-resources-v0",
            source_checked_at: then.toISOString(),
            source_publisher: "synthetic-publisher",
            source_url: "https://resources.example.invalid/source",
          };
          await admin.query(
            `INSERT INTO daily_energy.system_safety_resource_entry
              (id,"registryVersion","entryCode","regionCode","localeCode",
               "contentPayload","contentFingerprint",state)
             VALUES ($1,'synthetic-resources-v1','medical','CN','zh-CN',
               $2::jsonb,sha256(convert_to(($2::jsonb)::text,'UTF8')),'ACTIVE')`,
            [resourceId, JSON.stringify(resource)],
          );
          const candidate = await PostgresEveningSafetyStore.connect({
            applicationName: "ai013-fixed-response",
            connectionString: urls.safety,
            expectedDatabaseRole: "daily_energy_safety",
            fixedResponseMode: "SYNTHETIC_CANDIDATE",
            syntheticResources: {
              registryVersion: "synthetic-resources-v1",
              marketRegion: "CN",
              locale: "zh-CN",
              allowedHttpsHosts: [],
              allowedSystemActions: ["SYNTHETIC_ACTION"],
            },
          });
          resources.push(() => candidate.close());
          const subject = await seedAccount(admin);
          const input = {
            ...activation,
            accountId: subject.id,
            categoryCodes: ["SELF_HARM_OR_SUICIDE", "MEDICAL_EMERGENCY"],
          };
          const accepted = await candidate.activate(input);
          assert.equal(accepted.status, "ACCEPTED");
          const { view } = accepted;
          assert.equal(view.state, "ACTIVE");
          assert.equal(
            view.response_bundle_version,
            "safety-response-synthetic-zh-cn-v2",
          );
          const blockIds = view.blocks.map(({ block_id }) => block_id);
          assert.deepEqual(blockIds, [
            "DIRECT_ACKNOWLEDGEMENT_V1",
            "MEDICAL_EMERGENCY_ACTION_V1",
            "LOCAL_EMERGENCY_RESOURCE_V1",
            "TRUSTED_PERSON_V1",
            "PSYCHOLOGICAL_SUPPORT_V1",
            "PRODUCT_LIMIT_V1",
            "safety-recovery-v1",
          ]);
          const {
            rows: [plan],
          } = await admin.query(
            `SELECT p.id,p."blockIds",p."viewVersion",p."resourceEntryRefs",
                  e."responseVersion"
             FROM daily_energy.restricted_safety_state s
             JOIN daily_energy.restricted_safety_event e ON e.id=s."latestEventRef"
             JOIN daily_energy.restricted_safety_response_plan p ON p.id=s."responsePlanRef"
            WHERE s."accountId"=$1`,
            [subject.id],
          );
          assert.deepEqual(plan.blockIds, blockIds);
          assert.deepEqual(plan.resourceEntryRefs, [resourceId]);
          assert.deepEqual(
            view.blocks.find(({ kind }) => kind === "EMERGENCY_RESOURCE")
              .resources,
            [
              {
                resource_ref: resourceId,
                label: "合成医疗资源",
                action: "SHOW_TEXT",
                target: "SYNTHETIC_ACTION",
              },
            ],
          );
          assert.equal(plan.viewVersion, view.response_bundle_version);
          assert.equal(plan.responseVersion, view.response_bundle_version);
          assert.deepEqual(await candidate.activate(input), {
            status: "DUPLICATE",
            view,
          });
          const expiredReplay = await candidate.activate({
            ...input,
            now: new Date(resource.review_due_at),
          });
          assert.equal(expiredReplay.status, "DUPLICATE");
          assert.equal(expiredReplay.view.state, "ACTIVE");
          assert.ok(
            expiredReplay.view.blocks.every(
              ({ resources }) => resources.length === 0,
            ),
          );

          const defaultReplay = await safety.activate(input);
          assert.equal(defaultReplay.status, "DUPLICATE");
          assert.deepEqual(defaultReplay.view, generic.view);
          await admin.query(
            `UPDATE daily_energy.restricted_safety_response_plan
              SET "blockIds"=$2 WHERE id=$1`,
            [plan.id, blockIds.toReversed()],
          );
          assert.deepEqual(await candidate.activate(input), defaultReplay);
          assert.deepEqual(await evidenceCounts(admin, subject.id), {
            state: "ACTIVE",
            revision: 1,
            epoch: "1",
            events: 1,
            decisions: 1,
            plans: 1,
          });

          const recoveryVersion = "safety-recovery-v1";
          const start = (revision, ref) => ({
            step: "START",
            request: {
              expected_safety_revision: revision,
              command_ref: ref,
              recovery_action_version: recoveryVersion,
            },
          });
          const confirm = (revision, ref, recoveryRef) => ({
            step: "CONFIRM",
            request: {
              ...start(revision, ref).request,
              recovery_ref: recoveryRef,
            },
          });
          assert.equal(
            await candidate.applyRecovery(
              subject.id,
              start(1, "ai013-start-first"),
              activatedAt,
            ),
            "ACCEPTED",
          );
          const initialPending = await candidate.currentSafety(
            subject.id,
            activatedAt,
          );
          assert.equal(initialPending.view.state, "RECOVERY_PENDING");
          const staleConfirm = confirm(
            2,
            "ai013-confirm-first",
            initialPending.view.recovery_ref,
          );
          const repeated = await candidate.activate({
            ...input,
            commandRef: "synthetic-safety-again-013",
          });
          assert.equal(repeated.view.state, "ACTIVE");
          assert.equal(repeated.view.revision, 3);
          assert.equal(
            await candidate.applyRecovery(
              subject.id,
              staleConfirm,
              activatedAt,
              initialPending.epoch,
            ),
            "INVALID",
          );
          assert.equal(
            await candidate.applyRecovery(
              subject.id,
              start(3, "ai013-start-second"),
              activatedAt,
            ),
            "ACCEPTED",
          );
          const currentPending = await candidate.currentSafety(
            subject.id,
            activatedAt,
          );
          const confirmAt = new Date(activatedAt.getTime() + day);
          assert.equal(
            await candidate.applyRecovery(
              subject.id,
              confirm(
                4,
                "ai013-confirm-second",
                currentPending.view.recovery_ref,
              ),
              confirmAt,
            ),
            "ACCEPTED",
          );
          assert.equal(
            (await candidate.currentSafety(subject.id, confirmAt)).view.state,
            "CLEAR",
          );
          const { rows: receipts } = await admin.query(
            `SELECT "expiresAt", "retentionAnchorAt"
                FROM daily_energy.restricted_recovery_command_receipt WHERE "accountId"=$1`,
            [subject.id],
          );
          assert.equal(receipts.length, 3);
          const dueAt = new Date(confirmAt.getTime() + 30 * day);
          assert.ok(
            receipts.every(
              (receipt) =>
                receipt.expiresAt.getTime() === dueAt.getTime() &&
                receipt.retentionAnchorAt.getTime() === confirmAt.getTime(),
            ),
          );
          const pendingRetention = await restrictedQueue.listDataTasksDue(
            10,
            dueAt,
          );
          const recoveryDue = pendingRetention.find(
            ({ occurredAt }) => occurredAt === dueAt.toISOString(),
          );
          assert.ok(recoveryDue);
          assert.equal(
            (await consumeRetention(recoveryDue, dueAt)).outcomeCode,
            "SAFETY_RETENTION_PROCESSED",
          );
          const remaining = await admin.query(
            `SELECT id FROM daily_energy.restricted_recovery_command_receipt WHERE "accountId"=$1`,
            [subject.id],
          );
          assert.equal(remaining.rowCount, 0);
        },
      );
    } finally {
      for (const close of resources.reverse()) {
        await close();
      }
      await container.stop();
    }
  },
);
