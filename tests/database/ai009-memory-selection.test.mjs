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

const enabled = process.env.DATABASE_INTEGRATION === "1";
const prismaBin = path.resolve("node_modules/.bin/prisma");
const productDate = "2026-09-18";
const now = new Date("2026-09-18T05:00:00Z");
const bytes = (value) => createHash("sha256").update(value).digest();
const stateResponsePath = "expression.state_response";

function command(accountId, ref) {
  return {
    accountId,
    commandRef: ref,
    normalizedPayloadFingerprint: bytes(ref),
    now,
    productDate,
  };
}

async function createAccount(auth, consent, label) {
  const session = await auth.establishSession({
    identity: {
      keyVersion: "synthetic-key-v1",
      providerCode: "WECHAT_MINIAPP",
      subjectCiphertext: bytes(`${label}:identity`),
      subjectLookupToken: bytes(`${label}:lookup`),
    },
    newAccount: {
      ownerScopeToken: bytes(`${label}:owner`),
      stableSubjectCiphertext: bytes(`${label}:subject`),
      stableSubjectKeyVersion: "synthetic-key-v1",
    },
    now,
    session: {
      expiresAt: new Date(now.getTime() + 30 * 86_400_000),
      issuedAt: now,
      tokenHash: bytes(`${label}:session`),
    },
  });
  assert.equal(session.status, "ACTIVE");
  const accountId = session.session.accountId;
  assert.equal(
    (
      await consent.acceptConsent({
        ...command(accountId, `${label}-consent`),
        noticeVersion: "necessary-consent-v1",
      })
    ).status,
    "ACCEPTED",
  );
  assert.equal(
    (
      await consent.completeOnboarding({
        ...command(accountId, `${label}-onboarding`),
        expressionStyle: "BALANCED",
      })
    ).status,
    "ACCEPTED",
  );
  return accountId;
}

async function createPublishedResult(admin, accountId) {
  const checkinId = randomUUID();
  const intentId = randomUUID();
  const snapshotId = randomUUID();
  const resultId = randomUUID();
  const { renderMatterSelection } =
    await import("../ai-evaluation/synthetic-cases.mjs");
  const { dailyResultFingerprintV1 } =
    await import("../../packages/server-core/dist/modules/content-publication/public/index.js");
  const { facts, baseExpression } = renderMatterSelection(
    { status: "NO_ELIGIBLE_MEMORY" },
    productDate,
  );
  const result = {
    contract: "daily-content",
    schema_version: "2.0.0",
    identity: {
      result_id: resultId,
      user_ref: accountId,
      product_date: productDate,
      result_version: "daily-v2",
      generated_at: now.toISOString(),
    },
    input_snapshot_ref: snapshotId,
    facts,
    expression: baseExpression,
    source_dependencies: [],
    privacy_fallbacks: {},
    provenance: {
      input_snapshot_version: "snapshot-v1",
      rule_version: "daily-rule-v1",
      algorithm_version: "synthetic-algorithm-v1",
      generation_mode: "CONTROLLED_TEMPLATE",
      personalization_level: "FULL",
      template_version: "daily-template-v1",
      safety_policy_version: "safety-policy-v1",
    },
    validation: { status: "PASSED", validated_at: now.toISOString() },
  };
  await admin.query("BEGIN");
  try {
    await admin.query(
      `INSERT INTO app_morning_checkin
        (id,"accountId","productDate","productDatePolicyVersion",revision,
         mood,energy,sleep,"firstSubmittedAt","updatedAt","sourceCommandRef",
         "retentionPolicyVersion","retentionScope","retentionAnchorAt")
       VALUES ($1,$2,$3::date,'product-date-v1',1,'STEADY','STEADY','OKAY',
         $4,$4,$5,'retention-policy-v1','DAY',$4)`,
      [checkinId, accountId, productDate, now, randomUUID()],
    );
    await admin.query(
      `INSERT INTO app_morning_checkin_revision
        (id,"checkinId",revision,mood,energy,sleep,"commandRef",
         "retentionPolicyVersion","retentionScope","retentionAnchorAt")
       VALUES (gen_random_uuid(),$1,1,'STEADY','STEADY','OKAY',$2,
         'retention-policy-v1','DAY',$3)`,
      [checkinId, randomUUID(), now],
    );
    await admin.query(
      `INSERT INTO app_generation_intent
        (id,"accountId","targetProductDate","productDatePolicyVersion",
         "acceptedAt",revision,state,"resultVersion","manifestRef",
         "manifestFingerprint","inputSnapshotFingerprint","rootSeedMaterialRef",
         "completionGrantVersion","createdAt","updatedAt","retentionPolicyVersion",
         "retentionScope","retentionAnchorAt")
       VALUES ($1,$2,$3::date,'product-date-v1',$4,1,'RUNNING','daily-v2',
         'manifest-v2',$5,$6,'seed-v1','grant-v1',$4,$4,'retention-policy-v1',
         'DAY',$4)`,
      [
        intentId,
        accountId,
        productDate,
        now,
        bytes("manifest"),
        bytes("input"),
      ],
    );
    await admin.query(
      `INSERT INTO app_generation_input_snapshot
        (id,"generationIntentId","checkinId","checkinRevision","schemaVersion",
         "snapshotPayload","snapshotFingerprint","createdAt","retentionPolicyVersion",
         "retentionScope","retentionAnchorAt")
       VALUES ($1,$2,$3,1,'snapshot-v1','{}',$4,$5,
         'retention-policy-v1','DAY',$5)`,
      [snapshotId, intentId, checkinId, bytes("snapshot"), now],
    );
    await admin.query(
      `INSERT INTO app_published_daily_result
        (id,"accountId","generationIntentId","inputSnapshotId","productDate",
         "resultVersion","schemaVersion","generatedAt","ruleFactsPayload",
         "expressionCorePayload","provenancePayload","validationReceipt",
         "resultFingerprint","retentionPolicyVersion","retentionScope",
         "retentionAnchorAt")
       VALUES ($1,$2,$3,$4,$5::date,'daily-v2','2.0.0',$6,
         $7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11,'retention-policy-v1','DAY',$6)`,
      [
        resultId,
        accountId,
        intentId,
        snapshotId,
        productDate,
        now,
        JSON.stringify(result.facts),
        JSON.stringify(result.expression),
        JSON.stringify(result.provenance),
        JSON.stringify(result.validation),
        dailyResultFingerprintV1(result),
      ],
    );
    await admin.query(
      `INSERT INTO app_published_result_visibility
        (id,"resultId","sourceFingerprint","updatedAt","retentionPolicyVersion",
         "retentionScope","retentionAnchorAt")
       VALUES (gen_random_uuid(),$1,$2,$3,'retention-policy-v1','DAY',$3)`,
      [resultId, bytes("synthetic-visibility"), now],
    );
    const interactionId = randomUUID();
    await admin.query(
      `INSERT INTO app_daily_interaction
        (id,"accountId","resultId","productDate","updatedAt","retentionPolicyVersion",
         "retentionScope","retentionAnchorAt")
       VALUES ($1,$2,$3,$4,$5,'retention-policy-v1','DAY',$5)`,
      [interactionId, accountId, resultId, productDate, now],
    );
    await admin.query(
      `INSERT INTO app_daily_task_state
        (id,"interactionId","taskDefinitionId","taskKind","updatedAt",
         "retentionPolicyVersion","retentionScope","retentionAnchorAt")
       VALUES (gen_random_uuid(),$1,$2,$3,$4,'retention-policy-v1','DAY',$4)`,
      [
        interactionId,
        facts.optional_task_plan.task_id,
        facts.optional_task_plan.kind,
        now,
      ],
    );
    await admin.query(
      `UPDATE app_generation_intent
       SET state='SUCCEEDED',"publishedResultRef"=$2,revision=2,"updatedAt"=$3
       WHERE id=$1`,
      [intentId, resultId, now],
    );
    await admin.query("COMMIT");
    return resultId;
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

function memoryPublication(run, resultId) {
  const text = run.candidate.expression.state_response;
  return {
    selected: run.selection.candidate,
    resultId,
    productDate,
    now,
    protectedStateResponse: {
      ciphertext: Buffer.concat([Buffer.alloc(28, 9), bytes(text)]),
      keyVersion: "synthetic-memory-key-v1",
      fingerprint: bytes(text),
    },
    fallbackStateResponse: run.candidate.privacy_fallbacks[stateResponsePath],
  };
}

async function publishedFallback(admin, resultId) {
  const {
    rows: [row],
  } = await admin.query(
    `SELECT slot."fallbackPayload"->>'text' AS fallback,
            (SELECT count(*)::int FROM app_personalized_content_fragment
              WHERE "slotId"=slot.id) AS fragments,
            (SELECT count(*)::int FROM app_source_dependency dep
               JOIN app_personalized_content_fragment frag ON frag.id=dep."fragmentId"
              WHERE frag."slotId"=slot.id) AS dependencies
       FROM app_result_content_slot slot
      WHERE slot."resultId"=$1 AND slot."segmentPath"=$2`,
    [resultId, stateResponsePath],
  );
  return row;
}

test(
  "AI-009 PostgreSQL owner-scoped memory selection, revision recheck and worker least privilege",
  { skip: enabled ? false : "requires DATABASE_INTEGRATION=1" },
  async () => {
    const { PostgreSqlContainer } = await loadTestcontainers();
    const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
    const resources = [];
    try {
      const loginUrls = await bootstrapTestDatabase(
        container.getConnectionUri(),
      );
      await runNode("tooling/database/migrate.mjs", {
        DATABASE_URL: loginUrls.migration,
        PRISMA_BIN: prismaBin,
      });
      const { Client } = loadPg();
      const interactive = new Client({
        connectionString: loginUrls.interactive,
      });
      await interactive.connect();
      const admin = new Client({
        connectionString: container.getConnectionUri(),
      });
      await admin.connect();
      await admin.query("SET search_path TO daily_energy, pg_catalog");
      resources.push(interactive, admin);

      const api =
        await import("../../packages/server-adapters/dist/api/index.js");
      const workers =
        await import("../../packages/server-adapters/dist/worker-interactive/index.js");
      const restricted =
        await import("../../packages/server-adapters/dist/api-restricted/index.js");
      const { createDataTaskHandlers } =
        await import("../../packages/server-adapters/dist/worker-restricted/index.js");
      const { PostgresQueueStore } =
        await import("../../packages/server-adapters/dist/testing/index.js");
      const { resolveDailyMemoryStateResponseV2 } =
        await import("../../packages/server-core/dist/modules/memory/public/index.js");
      const { renderMatterSelection } =
        await import("../ai-evaluation/synthetic-cases.mjs");
      const auth = await api.PostgresAuthStore.connect({
        applicationName: "ai009-auth",
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const consent = await api.PostgresConsentProfileStore.connect({
        applicationName: "ai009-consent",
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const matters = await api.PostgresMatterStore.connect({
        applicationName: "ai009-matters",
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const memory = await workers.PostgresMemoryStore.connect({
        applicationName: "ai009-memory",
        connectionString: loginUrls.interactive,
        expectedDatabaseRole: "daily_energy_interactive",
      });
      const rights = await api.PostgresDataRightsStore.connect({
        applicationName: "ai009-rights",
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
      });
      const safety = await restricted.PostgresEveningSafetyStore.connect({
        applicationName: "ai009-safety",
        connectionString: loginUrls.safety,
        expectedDatabaseRole: "daily_energy_safety",
      });
      resources.push(auth, consent, matters, memory, rights, safety);
      const apiRole = new Client({ connectionString: loginUrls.api });
      await apiRole.connect();
      resources.push(apiRole);
      await assert.rejects(
        apiRole.query(
          'SELECT "payloadCiphertext" FROM daily_energy.app_personalized_content_fragment LIMIT 1',
        ),
        /permission denied/u,
      );
      let decodeCalls = 0;
      const protectedResponse = { ciphertext: Buffer.alloc(0), text: "" };
      const readConfig = {
        applicationName: "ai014-daily-read",
        connectionString: loginUrls.api,
        expectedDatabaseRole: "daily_energy_api",
        cache: {
          async get() {
            throw new Error("DAILY_V2_MUST_BYPASS_CACHE");
          },
          async set() {
            throw new Error("DAILY_V2_MUST_BYPASS_CACHE");
          },
          async close() {},
        },
      };
      const read = await api.PostgresDailyGenerationStore.connect({
        ...readConfig,
        revealDailyMemoryFragment({ ciphertext, keyVersion }) {
          decodeCalls++;
          if (
            keyVersion !== "synthetic-memory-key-v1" ||
            !ciphertext.equals(protectedResponse.ciphertext)
          ) {
            throw new Error("DAILY_V2_WRONG_SYNTHETIC_FRAGMENT");
          }
          return protectedResponse.text;
        },
      });
      const readWithoutDecoder =
        await api.PostgresDailyGenerationStore.connect(readConfig);
      resources.push(read, readWithoutDecoder);

      const owner = await createAccount(auth, consent, "ai009-owner");
      const other = await createAccount(auth, consent, "ai009-other");
      const created = await matters.create({
        ...command(owner, "ai009-create-matter"),
        dailyUseGranted: true,
        targetProductDate: "2026-09-20",
        title: {
          ciphertext: Buffer.concat([
            Buffer.alloc(28, 7),
            Buffer.from("synthetic-private-title"),
          ]),
          keyVersion: "synthetic-matter-key-v1",
        },
        weeklyUseGranted: false,
      });
      assert.equal(created.status, "ACCEPTED");
      if (created.status !== "ACCEPTED") {
        throw new Error("AI009_CREATE_FAILED");
      }
      const sourceRef = created.value.matterRef;
      await assert.rejects(
        admin.query(
          `UPDATE app_important_matter
              SET "memorySafetySourceRevision"=revision+1,
                  "memorySafetyPolicyVersion"='safety-v1',
                  "memorySafetyRuleVersion"='rules-v1',
                  "memorySafetyClassifierVersion"='classifier-v1',
                  "memorySafetyFingerprint"=$2,"memorySafetyClearedAt"=$3
            WHERE id=$1`,
          [sourceRef, bytes("invalid-proof"), now],
        ),
        /app_matter_memory_safety_complete_check/u,
      );
      const query = { ownerRef: owner, productDate };
      assert.equal(
        (await memory.resolveDaily(query)).status,
        "NO_ELIGIBLE_MEMORY",
      );
      assert.equal(
        (await memory.resolveDaily({ ownerRef: other, productDate })).status,
        "NO_ELIGIBLE_MEMORY",
      );

      const preferences = await consent.getMemoryPreferences(owner);
      assert.ok(preferences);
      assert.equal(
        (
          await consent.updateMemoryPreferences({
            ...command(owner, "ai009-enable-memory"),
            expectedRevision: preferences.revision,
            masterEnabled: true,
            dailyUseEnabled: true,
            weeklyUseEnabled: false,
            requiresConsent: true,
          })
        ).status,
        "ACCEPTED",
      );
      assert.equal(
        (await memory.resolveDaily(query)).status,
        "NO_ELIGIBLE_MEMORY",
      );
      const confirmed = await matters.update({
        ...command(owner, "ai009-confirm-current-safety"),
        clearTargetDate: false,
        expectedRevision: created.value.revision,
        matterRef: sourceRef,
        memorySafetyProof: {
          classifierVersion: "synthetic-classifier-v1",
          irreversibleFingerprint: bytes("ai009:source-clear"),
          policyVersion: "safety-v1",
          ruleVersion: "safety-rules-v1",
        },
      });
      assert.equal(confirmed.status, "ACCEPTED");
      const selected = await memory.resolveDaily(query);
      assert.equal(selected.status, "SELECTED");
      if (selected.status !== "SELECTED") {
        throw new Error("AI009_SELECTION_FAILED");
      }
      assert.equal(selected.candidate.sourceRef, sourceRef);
      assert.equal(
        JSON.stringify(selected).includes("synthetic-private-title"),
        false,
      );
      assert.equal(
        await memory.recheckDaily(selected.candidate, productDate),
        true,
      );
      const currentPreference = await consent.getMemoryPreferences(owner);
      assert.ok(currentPreference);
      assert.equal(
        (
          await consent.updateMemoryPreferences({
            ...command(owner, "ai009-disable-memory"),
            expectedRevision: currentPreference.revision,
            masterEnabled: false,
            dailyUseEnabled: true,
            weeklyUseEnabled: false,
            requiresConsent: true,
          })
        ).status,
        "ACCEPTED",
      );
      assert.equal(
        await memory.recheckDaily(selected.candidate, productDate),
        false,
      );
      const disabledPreference = await consent.getMemoryPreferences(owner);
      assert.ok(disabledPreference);
      assert.equal(
        (
          await consent.updateMemoryPreferences({
            ...command(owner, "ai009-reenable-memory"),
            expectedRevision: disabledPreference.revision,
            masterEnabled: true,
            dailyUseEnabled: true,
            weeklyUseEnabled: false,
            requiresConsent: true,
          })
        ).status,
        "ACCEPTED",
      );
      assert.equal(
        await memory.recheckDaily(selected.candidate, productDate),
        false,
      );
      const reenabled = await memory.resolveDaily(query);
      assert.equal(reenabled.status, "SELECTED");
      if (reenabled.status !== "SELECTED") {
        throw new Error("AI009_REENABLE_FAILED");
      }

      await assert.rejects(
        interactive.query(
          'SELECT "titleCiphertext" FROM daily_energy.app_important_matter LIMIT 1',
        ),
        /permission denied/u,
      );
      await assert.rejects(
        interactive.query(
          "DELETE FROM daily_energy.app_important_matter WHERE id=$1",
          [sourceRef],
        ),
        /permission denied/u,
      );
      const revoked = await matters.update({
        ...command(owner, "ai009-revoke-daily"),
        clearTargetDate: false,
        expectedRevision: created.value.revision,
        matterRef: sourceRef,
        dailyUseGranted: false,
      });
      assert.equal(revoked.status, "ACCEPTED");
      assert.equal(
        await memory.recheckDaily(reenabled.candidate, productDate),
        false,
      );
      assert.equal(
        (await memory.resolveDaily(query)).status,
        "NO_ELIGIBLE_MEMORY",
      );
      if (revoked.status !== "ACCEPTED") {
        throw new Error("AI009_REVOKE_FAILED");
      }
      const restored = await matters.update({
        ...command(owner, "ai009-restore-daily"),
        clearTargetDate: false,
        expectedRevision: revoked.value.revision,
        matterRef: sourceRef,
        dailyUseGranted: true,
        memorySafetyProof: {
          classifierVersion: "synthetic-classifier-v1",
          irreversibleFingerprint: bytes("ai009:source-clear-restored"),
          policyVersion: "safety-v1",
          ruleVersion: "safety-rules-v1",
        },
      });
      assert.equal(restored.status, "ACCEPTED");
      const publishable = await memory.resolveDaily(query);
      assert.equal(publishable.status, "SELECTED");
      if (publishable.status !== "SELECTED") {
        throw new Error("AI009_PUBLISHABLE_SELECTION_FAILED");
      }
      const resultId = await createPublishedResult(admin, owner);
      assert.deepEqual(await read.getToday({ accountId: owner, productDate }), {
        status: "NOT_FOUND",
      });
      let commitFailureDiagnostic;
      const commitOutcome = await memory.commitDailyUse({
        selected: publishable.candidate,
        productDate,
        resultId,
        protectedStateResponse: {
          ciphertext: Buffer.concat([
            Buffer.alloc(28, 9),
            Buffer.from("synthetic-memory-state-response"),
          ]),
          keyVersion: "synthetic-memory-key-v1",
          fingerprint: bytes("ai009:memory-fragment"),
        },
        fallbackStateResponse: "今天先按自己的节奏，稳稳放下一个清楚的小步骤。",
        now,
        hooks: {
          onFailure: async (diagnostic) => {
            commitFailureDiagnostic = diagnostic;
          },
        },
      });
      assert.equal(
        commitOutcome,
        "COMMITTED",
        `memory publication failed: ${JSON.stringify(commitFailureDiagnostic ?? {})}`,
      );
      assert.equal(
        await memory.commitDailyUse({
          selected: publishable.candidate,
          productDate,
          resultId,
          protectedStateResponse: {
            ciphertext: Buffer.concat([
              Buffer.alloc(28, 9),
              Buffer.from("synthetic-memory-state-response"),
            ]),
            keyVersion: "synthetic-memory-key-v1",
            fingerprint: bytes("ai009:memory-fragment"),
          },
          fallbackStateResponse:
            "今天先按自己的节奏，稳稳放下一个清楚的小步骤。",
          now,
        }),
        "DUPLICATE",
      );
      const attachmentCounts = (
        await admin.query(
          `SELECT
            (SELECT count(*)::int FROM app_result_content_slot
              WHERE "resultId"=$1) AS slots,
            (SELECT count(*)::int FROM app_memory_mention_receipt
              WHERE "resultId"=$1) AS mentions,
            (SELECT count(*)::int FROM app_source_dependency dependency
              JOIN app_personalized_content_fragment fragment
                ON fragment.id=dependency."fragmentId"
              JOIN app_result_content_slot slot ON slot.id=fragment."slotId"
              WHERE slot."resultId"=$1) AS dependencies`,
          [resultId],
        )
      ).rows[0];
      assert.deepEqual(attachmentCounts, {
        dependencies: 1,
        mentions: 1,
        slots: 1,
      });
      await assert.rejects(
        interactive.query(
          'SELECT "payloadCiphertext" FROM daily_energy.app_personalized_content_fragment LIMIT 1',
        ),
        /permission denied/u,
      );
      await assert.rejects(
        interactive.query(
          'DELETE FROM daily_energy.app_source_dependency WHERE "sourceRef"=$1',
          [sourceRef],
        ),
        /permission denied/u,
      );
      assert.equal(
        await memory.isDailyDependencyValid({
          ownerRef: owner,
          productDate,
          resultId,
        }),
        true,
      );
      assert.equal(
        (await memory.resolveDaily(query)).status,
        "NO_ELIGIBLE_MEMORY",
      );
      const otherPreferences = await consent.getMemoryPreferences(other);
      assert.ok(otherPreferences);
      assert.equal(
        (
          await consent.updateMemoryPreferences({
            ...command(other, "ai009-enable-other-memory"),
            expectedRevision: otherPreferences.revision,
            masterEnabled: true,
            dailyUseEnabled: true,
            weeklyUseEnabled: false,
            requiresConsent: true,
          })
        ).status,
        "ACCEPTED",
      );
      const secondMatter = await matters.create({
        ...command(other, "ai009-create-second-matter"),
        dailyUseGranted: true,
        memorySafetyProof: {
          classifierVersion: "synthetic-classifier-v1",
          irreversibleFingerprint: bytes("ai009:second-source-clear"),
          policyVersion: "safety-v1",
          ruleVersion: "safety-rules-v1",
        },
        targetProductDate: "2026-09-21",
        title: {
          ciphertext: Buffer.concat([
            Buffer.alloc(28, 8),
            Buffer.from("synthetic-second-private-title"),
          ]),
          keyVersion: "synthetic-matter-key-v1",
        },
        weeklyUseGranted: false,
      });
      assert.equal(secondMatter.status, "ACCEPTED");
      const secondSelection = await memory.resolveDaily({
        ownerRef: other,
        productDate,
      });
      assert.equal(secondSelection.status, "SELECTED");
      if (secondSelection.status !== "SELECTED") {
        throw new Error("AI009_SECOND_SELECTION_FAILED");
      }
      const failedResultId = await createPublishedResult(admin, other);
      assert.equal(
        await memory.commitDailyUse({
          selected: secondSelection.candidate,
          productDate,
          resultId: failedResultId,
          protectedStateResponse: {
            ciphertext: Buffer.concat([
              Buffer.alloc(28, 6),
              Buffer.from("synthetic-failed-memory-fragment"),
            ]),
            keyVersion: "synthetic-memory-key-v1",
            fingerprint: bytes("ai009:failed-memory-fragment"),
          },
          fallbackStateResponse:
            "今天先按自己的节奏，稳稳放下一个清楚的小步骤。",
          now,
          hooks: {
            beforeCommit: async () => {
              throw new Error("SYNTHETIC_BEFORE_COMMIT_FAILURE");
            },
          },
        }),
        "FALLBACK_REQUIRED",
      );
      const rolledBack = (
        await admin.query(
          `SELECT
            (SELECT count(*)::int FROM app_result_content_slot
              WHERE "resultId"=$1) AS slots,
            (SELECT count(*)::int FROM app_memory_mention_receipt
              WHERE "resultId"=$1) AS mentions`,
          [failedResultId],
        )
      ).rows[0];
      assert.deepEqual(rolledBack, { mentions: 0, slots: 0 });

      const otherQuery = { ownerRef: other, productDate };
      const frozen = renderMatterSelection(secondSelection, productDate);
      assert.equal(frozen.candidate.memory_bindings.length, 1);
      const nextDay = renderMatterSelection(
        await memory.resolveDaily({ ...otherQuery, productDate: "2026-09-22" }),
        "2026-09-22",
      );
      assert.deepEqual(nextDay.candidate.memory_bindings, []);
      assert.deepEqual(nextDay.candidate.expression, nextDay.baseExpression);

      // The candidate is frozen before the grant is revoked.
      const revokedDuringExpression = await matters.update({
        ...command(other, "ai014-revoke-during-expression"),
        clearTargetDate: false,
        expectedRevision: secondMatter.value.revision,
        matterRef: secondMatter.value.matterRef,
        dailyUseGranted: false,
      });
      assert.equal(revokedDuringExpression.status, "ACCEPTED");
      assert.equal(
        await memory.recheckDaily(frozen.selection.candidate, productDate),
        false,
      );
      assert.equal(
        await memory.commitDailyUse(memoryPublication(frozen, failedResultId)),
        "FALLBACK_REQUIRED",
      );
      assert.equal(await publishedFallback(admin, failedResultId), undefined);
      const withoutGrant = renderMatterSelection(
        await memory.resolveDaily(otherQuery),
        productDate,
      );
      assert.deepEqual(withoutGrant.candidate.memory_bindings, []);
      assert.deepEqual(
        withoutGrant.candidate.expression,
        withoutGrant.baseExpression,
      );
      const oldFact =
        frozen.candidate.memory_bindings[0].exact_memory_fact_refs[0];
      assert.ok(frozen.compiled.inputJson.includes(oldFact));
      assert.ok(!withoutGrant.compiled.inputJson.includes(oldFact));

      const newlyAuthorized = await matters.update({
        ...command(other, "ai014-reauthorize-for-delete"),
        clearTargetDate: false,
        expectedRevision: revokedDuringExpression.value.revision,
        matterRef: revokedDuringExpression.value.matterRef,
        dailyUseGranted: true,
        memorySafetyProof: {
          classifierVersion: "synthetic-classifier-v1",
          irreversibleFingerprint: bytes("ai014:fresh-source-clear"),
          policyVersion: "safety-v1",
          ruleVersion: "safety-rules-v1",
        },
      });
      assert.equal(newlyAuthorized.status, "ACCEPTED");
      const active = renderMatterSelection(
        await memory.resolveDaily(otherQuery),
        productDate,
      );
      assert.equal(active.selection.status, "SELECTED");
      const publication = memoryPublication(active, failedResultId);
      protectedResponse.ciphertext =
        publication.protectedStateResponse.ciphertext;
      protectedResponse.text = active.candidate.expression.state_response;
      assert.equal(await memory.commitDailyUse(publication), "COMMITTED");
      const published = { ...otherQuery, resultId: failedResultId };
      assert.equal(await memory.isDailyDependencyValid(published), true);
      const ready = await publishedFallback(admin, failedResultId);
      assert.deepEqual(ready, {
        fallback: active.baseExpression.state_response,
        fragments: 1,
        dependencies: 1,
      });
      const readQuery = { accountId: other, productDate };
      const today = await read.getToday(readQuery);
      assert.equal(today.status, "FOUND");
      assert.equal(today.value.content.schema_version, "1.0.0");
      assert.equal(today.value.content.result_id, failedResultId);
      assert.equal(today.value.content.state_response, protectedResponse.text);
      const liveHistory = await read.getByDate({
        ...readQuery,
        currentProductDate: "2026-09-19",
      });
      assert.equal(liveHistory.status, "FOUND");
      assert.deepEqual(liveHistory.value.content, today.value.content);
      assert.doesNotMatch(
        JSON.stringify(liveHistory.value),
        /synthetic-second-private-title|synthetic-memory-key|source_ref|grant_ref/u,
      );
      assert.equal(decodeCalls, 2);
      const expired = await read.getByDate({
        ...readQuery,
        currentProductDate: "2026-09-22",
      });
      assert.equal(expired.status, "FOUND");
      assert.deepEqual(expired.value.content, {
        ...today.value.content,
        state_response: ready.fallback,
      });
      assert.equal(decodeCalls, 2);
      const disabledDecoder = await readWithoutDecoder.getToday(readQuery);
      assert.equal(disabledDecoder.status, "FOUND");
      assert.deepEqual(disabledDecoder.value.content, expired.value.content);
      const foreignSlot = await apiRole.query(
        "SELECT * FROM daily_energy.read_daily_memory_slot($1,$2,$3,$3,'necessary-consent-v1',true)",
        [owner, failedResultId, productDate],
      );
      assert.equal(foreignSlot.rowCount, 0);
      await assert.rejects(
        interactive.query(
          "SELECT * FROM daily_energy.read_daily_memory_slot($1,$2,$3,$3,'necessary-consent-v1',true)",
          [other, failedResultId, productDate],
        ),
        /permission denied/u,
      );
      protectedResponse.text = "今天先把手上的安排缩小一点，再给自己留个停顿。";
      assert.deepEqual(
        (await read.getToday(readQuery)).value?.content,
        expired.value.content,
      );
      const callsAfterMismatch = decodeCalls;
      assert.equal(callsAfterMismatch, 3);
      await admin.query(
        'UPDATE app_result_content_slot SET "fallbackFingerprint"=$2 WHERE "resultId"=$1',
        [failedResultId, bytes("synthetic-invalid-fallback")],
      );
      assert.deepEqual(await read.getToday(readQuery), { status: "NOT_FOUND" });
      await admin.query(
        'UPDATE app_result_content_slot SET "fallbackFingerprint"=$2 WHERE "resultId"=$1',
        [failedResultId, bytes(ready.fallback)],
      );

      const deletedAt = new Date(now.getTime() + 1_000);
      const cleanupAt = new Date(deletedAt.getTime() + 1_000);
      const deletionTask = await rights.deleteMatter({
        accountId: other,
        commandRef: "ai014-delete-after-publication",
        confirmationVersion: "data-rights-matter-v1",
        expectedRevision: newlyAuthorized.value.revision,
        fingerprint: bytes("ai014:delete-after-publication"),
        matterRef: newlyAuthorized.value.matterRef,
        now: deletedAt,
      });
      assert.equal(deletionTask.scope, "MATTER");
      assert.deepEqual(
        (await read.getToday(readQuery)).value?.content,
        expired.value.content,
      );
      assert.deepEqual(
        (
          await read.getByDate({
            ...readQuery,
            currentProductDate: "2026-09-19",
          })
        ).value?.content,
        expired.value.content,
      );
      assert.equal(decodeCalls, callsAfterMismatch);
      assert.equal(await memory.isDailyDependencyValid(published), false);
      assert.equal(
        await memory.recheckDaily(active.selection.candidate, productDate),
        false,
      );
      const afterDelete = renderMatterSelection(
        await memory.resolveDaily(otherQuery),
        productDate,
      );
      assert.deepEqual(afterDelete.candidate, withoutGrant.candidate);
      assert.equal(
        afterDelete.compiled.inputJson,
        withoutGrant.compiled.inputJson,
      );
      assert.deepEqual(
        resolveDailyMemoryStateResponseV2({
          dependencyValid: await memory.isDailyDependencyValid(published),
          personalizedStateResponse: active.candidate.expression.state_response,
          fallbackStateResponse: ready.fallback,
        }),
        {
          mode: "FALLBACK",
          stateResponse: active.baseExpression.state_response,
        },
      );

      const queue = await PostgresQueueStore.connect({
        applicationName: "ai014-memory-delete",
        connectionString: loginUrls.deletion,
        expectedDatabaseRole: "daily_energy_deletion",
        profile: "worker-restricted",
      });
      resources.push(queue);
      const due = (await queue.listDataTasksDue(20, cleanupAt)).find(
        (item) => item.aggregateRef === deletionTask.task_ref,
      );
      const cleanup = createDataTaskHandlers(() => cleanupAt).find(
        (handler) => handler.eventType === "DataTaskDue",
      );
      assert.ok(due && cleanup);
      const completed = await queue.consumeInbox(
        "restricted-data-task",
        due,
        (transaction) => cleanup.handle(due, transaction),
      );
      assert.equal(completed.outcomeCode, "SUCCEEDED");
      assert.deepEqual(await publishedFallback(admin, failedResultId), {
        fallback: ready.fallback,
        fragments: 0,
        dependencies: 0,
      });
      assert.equal(await memory.isDailyDependencyValid(published), false);
      assert.deepEqual(await memory.resolveDaily(otherQuery), {
        status: "NO_ELIGIBLE_MEMORY",
      });
      const cleanedSource = (
        await admin.query(
          `SELECT
             (SELECT count(*)::int FROM app_important_matter WHERE id=$1) AS matters,
             (SELECT count(*)::int FROM app_memory_mention_receipt
               WHERE "resultId"=$2) AS mentions,
             (SELECT count(*)::int FROM app_published_daily_result WHERE id=$2) AS results`,
          [newlyAuthorized.value.matterRef, failedResultId],
        )
      ).rows[0];
      assert.deepEqual(cleanedSource, { matters: 0, mentions: 0, results: 1 });
      assert.deepEqual(
        (await read.getToday(readQuery)).value?.content,
        expired.value.content,
      );

      const revokePublishedGrant = await matters.update({
        ...command(owner, "ai014-revoke-published-matter"),
        clearTargetDate: false,
        expectedRevision: restored.value.revision,
        matterRef: sourceRef,
        dailyUseGranted: false,
      });
      assert.equal(revokePublishedGrant.status, "ACCEPTED");
      const revokedHistory = await read.getByDate({
        accountId: owner,
        productDate,
        currentProductDate: "2026-09-19",
      });
      assert.equal(revokedHistory.status, "FOUND");
      assert.equal(
        revokedHistory.value.content.state_response,
        "今天先按自己的节奏，稳稳放下一个清楚的小步骤。",
      );
      assert.equal(decodeCalls, callsAfterMismatch);

      assert.equal(
        (
          await safety.activate({
            accountId: owner,
            categoryCodes: ["SELF_HARM_OR_SUICIDE"],
            classifierVersion: "synthetic-classifier-v1",
            commandRef: "ai009-safety-activation",
            irreversibleFingerprint: bytes("ai009:safety"),
            now,
            policyVersion: "safety-v1",
            ruleVersion: "safety-rules-v1",
            surfaceCode: "MEM-002",
          })
        ).status,
        "ACCEPTED",
      );
      assert.equal(
        (await memory.resolveDaily(query)).status,
        "NO_ELIGIBLE_MEMORY",
      );
      assert.equal(
        await memory.isDailyDependencyValid({
          ownerRef: owner,
          productDate,
          resultId,
        }),
        false,
      );
      if (restored.status !== "ACCEPTED") {
        throw new Error("AI009_RESTORE_FAILED");
      }
      const deletion = await rights.deleteMatter({
        accountId: owner,
        commandRef: "ai009-delete-matter",
        confirmationVersion: "data-rights-matter-v1",
        expectedRevision: revokePublishedGrant.value.revision,
        fingerprint: bytes("ai009:delete"),
        matterRef: sourceRef,
        now,
      });
      assert.equal(deletion.scope, "MATTER");
      assert.equal(
        (await memory.resolveDaily(query)).status,
        "NO_ELIGIBLE_MEMORY",
      );
      assert.equal(
        await memory.isDailyDependencyValid({
          ownerRef: owner,
          productDate,
          resultId,
        }),
        false,
      );
      await memory.close();
      assert.equal(
        (await memory.resolveDaily(query)).status,
        "NO_ELIGIBLE_MEMORY",
      );
      assert.equal(
        await memory.recheckDaily(selected.candidate, productDate),
        false,
      );
    } finally {
      for (const resource of resources.reverse()) {
        if (typeof resource.close === "function") {
          await resource.close();
        } else {
          await resource.end();
        }
      }
      await container.stop();
    }
  },
);
