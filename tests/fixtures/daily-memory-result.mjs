import { createHash, randomUUID } from "node:crypto";

const bytes = (value) => createHash("sha256").update(value).digest();
const stateResponsePath = "expression.state_response";

export async function createSyntheticDailyMemoryResult(
  admin,
  { accountId, productDate, now },
) {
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

export function syntheticMemoryPublication(
  run,
  { resultId, productDate, now },
) {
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
