SET search_path TO "daily_energy", pg_catalog;

-- The API reads one checked slot, never the source title or the dependency graph.
CREATE OR REPLACE FUNCTION "daily_energy"."read_daily_memory_slot"(
  target_account_id uuid,
  target_result_id uuid,
  result_product_date date,
  current_product_date date,
  current_notice_version text,
  include_protected_fragment boolean
)
RETURNS TABLE (
  "fallbackPayload" jsonb,
  "fallbackFingerprint" bytea,
  "payloadCiphertext" bytea,
  "payloadKeyVersion" varchar,
  "payloadFingerprint" bytea
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = "daily_energy", pg_catalog
AS $$
  SELECT slot."fallbackPayload", slot."fallbackFingerprint",
         eligible."payloadCiphertext", eligible."payloadKeyVersion", eligible."payloadFingerprint"
    FROM app_published_daily_result result
    JOIN app_published_result_visibility visibility
      ON visibility."resultId" = result.id AND visibility.state = 'AVAILABLE'
    JOIN app_result_content_slot slot
      ON slot."resultId" = result.id
     AND slot."segmentPath" = 'expression.state_response'
     AND slot."fallbackSchemaVersion" = 'daily-memory-fragment-v2'
    LEFT JOIN LATERAL (
      SELECT fragment."payloadCiphertext", fragment."payloadKeyVersion", fragment."payloadFingerprint"
        FROM app_personalized_content_fragment fragment
        JOIN app_source_dependency dependency ON dependency."fragmentId" = fragment.id
        JOIN app_important_matter matter
          ON matter.id = dependency."sourceRef"
         AND matter."accountId" = result."accountId"
        JOIN app_memory_purpose_grant grant_row
          ON grant_row.id = dependency."grantRef"
         AND grant_row."accountId" = result."accountId"
         AND grant_row."sourceType" = 'MATTER'
         AND grant_row."sourceRef" = matter.id
         AND grant_row.purpose = 'DAILY_EXPRESSION'
        JOIN app_memory_master_preference master
          ON master."accountId" = result."accountId"
        CROSS JOIN LATERAL (
          SELECT resolve_ai008_matter_guard_snapshot(
            result."accountId", matter.id, current_notice_version
          ) AS facts
        ) live
       WHERE include_protected_fragment
         AND fragment."slotId" = slot.id
         AND fragment."schemaVersion" = slot."fallbackSchemaVersion"
         AND (fragment."expiresAt" IS NULL OR fragment."expiresAt" > statement_timestamp())
         AND dependency."sourceType" = 'MATTER'
         AND dependency.purpose = 'DAILY_EXPRESSION'
         AND dependency."policyVersion" = 'memory-policy-v1'
         AND dependency."validAtPublish"
         AND dependency."invalidatedAt" IS NULL
         AND (dependency."expiresAt" IS NULL OR dependency."expiresAt" > statement_timestamp())
         AND dependency."segmentPaths" = ARRAY['expression.state_response']
         AND dependency."fallbackPaths" = ARRAY['expression.state_response']
         AND (SELECT count(*) FROM app_source_dependency sibling WHERE sibling."fragmentId" = fragment.id) = 1
         AND master."continuityEnabled" AND master."dailyExpressionEnabled"
         AND master.revision = dependency."masterRevision"
         AND grant_row.state = 'ACTIVE'
         AND grant_row.revision = dependency."grantRevision"
         AND grant_row."policyVersion" = dependency."policyVersion"
         AND matter.state = 'ACTIVE'
         AND matter.revision = dependency."sourceRevision"
         AND matter."memorySafetySourceRevision" = matter.revision
         AND matter."memorySafetyPolicyVersion" = dependency."sourceSafetyPolicyVersion"
         AND matter."memorySafetyRuleVersion" = dependency."sourceSafetyRuleVersion"
         AND matter."memorySafetyClassifierVersion" = dependency."sourceSafetyClassifierVersion"
         AND matter."memorySafetyFingerprint" = dependency."sourceSafetyFingerprint"
         AND live.facts->>'status' = 'ALLOWED'
         AND live.facts->>'account_revision' = dependency."accountRevision"::text
         AND live.facts->>'safety_epoch' = dependency."safetyEpoch"::text
         AND live.facts->>'deletion_epoch' = dependency."deletionEpoch"::text
         AND matter."createdProductDate" <= result_product_date
         AND result_product_date >= COALESCE(matter."targetProductDate" - 3, matter."createdProductDate")
         AND current_product_date <= dependency."validUntilProductDate"
         AND dependency."validUntilProductDate" = COALESCE(matter."targetProductDate", matter."createdProductDate" + 6)
         AND dependency."temporalRelation" = CASE
           WHEN matter."targetProductDate" IS NULL THEN 'UNSPECIFIED'
           WHEN matter."targetProductDate" = result_product_date THEN 'TARGET_TODAY'
           ELSE 'FUTURE_WINDOW'
         END
    ) eligible ON true
   WHERE result.id = target_result_id
     AND result."accountId" = target_account_id
     AND result."productDate" = result_product_date
     AND result."resultVersion" = 'daily-v2' AND result."schemaVersion" = '2.0.0'
     AND result_product_date <= current_product_date
     AND (slot."expiresAt" IS NULL OR slot."expiresAt" > statement_timestamp())
     AND resolve_generation_guard_snapshot(
       target_account_id, result_product_date, current_notice_version
     )->>'status' = 'ALLOWED';
$$;

REVOKE ALL ON FUNCTION "daily_energy"."read_daily_memory_slot"(uuid, uuid, date, date, text, boolean)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "daily_energy"."read_daily_memory_slot"(uuid, uuid, date, date, text, boolean)
TO "daily_energy_api";
