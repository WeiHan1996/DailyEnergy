SET search_path TO "daily_energy", pg_catalog;

-- Recovery receipts follow the same first-CLEAR anchor and restricted purge.
CREATE OR REPLACE FUNCTION "daily_energy"."ai012_safety_transition"()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = "daily_energy", pg_catalog AS $$
BEGIN
  IF TG_OP='UPDATE' OR NEW.state IN ('ACTIVE','RECOVERY_PENDING') THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW."accountId"::text,20400));
  END IF;
  IF NEW.state IN ('ACTIVE','RECOVERY_PENDING') THEN
    PERFORM ai012_suppress_safety_work(NEW."accountId",NEW."updatedAt");
  ELSIF TG_OP='UPDATE' AND OLD.state IN ('ACTIVE','RECOVERY_PENDING') THEN
    -- The first CLEAR for this cohort sets the window. A later activation or
    -- CLEAR must never renew it. No ordinary-flow task can target these rows.
    UPDATE restricted_safety_event SET "retentionAnchorAt"=NEW."updatedAt",
      "expiresAt"=NEW."updatedAt"+interval '720 hours'
      WHERE "accountId"=NEW."accountId" AND "expiresAt" IS NULL
        AND "retentionPolicyVersion"='retention-policy-v1';
    UPDATE restricted_safety_decision SET "retentionAnchorAt"=NEW."updatedAt",
      "expiresAt"=NEW."updatedAt"+interval '720 hours'
      WHERE "accountId"=NEW."accountId" AND level='HIGH_RISK' AND "expiresAt" IS NULL
        AND "retentionPolicyVersion"='retention-policy-v1';
    UPDATE restricted_safety_response_plan SET "retentionAnchorAt"=NEW."updatedAt",
      "expiresAt"=NEW."updatedAt"+interval '720 hours'
      WHERE "accountId"=NEW."accountId" AND "expiresAt" IS NULL
        AND "retentionPolicyVersion"='retention-policy-v1';
    UPDATE restricted_recovery_command_receipt SET "retentionAnchorAt"=NEW."updatedAt",
      "expiresAt"=NEW."updatedAt"+interval '720 hours'
      WHERE "accountId"=NEW."accountId" AND "expiresAt" IS NULL
        AND "retentionPolicyVersion"='retention-policy-v1';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "daily_energy"."list_ai012_safety_retention_due"(checked_at timestamptz, batch_limit integer)
RETURNS TABLE ("stateRef" uuid, "rowRef" uuid, revision integer, "dueAt" timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = "daily_energy", pg_catalog AS $$
  WITH due AS (
    SELECT id,"accountId","expiresAt" FROM restricted_safety_event
    WHERE "expiresAt"<=LEAST(checked_at,statement_timestamp()) AND "retentionPolicyVersion"='retention-policy-v1'
    UNION ALL
    SELECT id,"accountId","expiresAt" FROM restricted_safety_decision
    WHERE "expiresAt"<=LEAST(checked_at,statement_timestamp()) AND level='HIGH_RISK'
      AND "retentionPolicyVersion"='retention-policy-v1'
    UNION ALL
    SELECT id,"accountId","expiresAt" FROM restricted_safety_response_plan
    WHERE "expiresAt"<=LEAST(checked_at,statement_timestamp()) AND "retentionPolicyVersion"='retention-policy-v1'
    UNION ALL
    SELECT id,"accountId","expiresAt" FROM restricted_recovery_command_receipt
    WHERE "expiresAt"<=LEAST(checked_at,statement_timestamp()) AND "retentionPolicyVersion"='retention-policy-v1'
  ), first_due AS (
    SELECT DISTINCT ON (due."accountId") due.* FROM due
    ORDER BY due."accountId",due."expiresAt",due.id
  )
  SELECT state.id,due.id,state.revision,due."expiresAt"
  FROM first_due due JOIN restricted_safety_state state USING ("accountId")
  WHERE checked_at IS NOT NULL AND batch_limit IS NOT NULL
    AND NOT ai012_safety_retention_held(due."accountId",LEAST(checked_at,statement_timestamp()))
  ORDER BY due."expiresAt",due.id LIMIT GREATEST(0,LEAST(batch_limit,500));
$$;

CREATE OR REPLACE FUNCTION "daily_energy"."execute_ai012_safety_retention"(state_ref uuid, checked_at timestamptz)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = "daily_energy", pg_catalog AS $$
DECLARE owner_id uuid; cutoff_at timestamptz := LEAST(checked_at,statement_timestamp());
BEGIN
  IF checked_at IS NULL THEN RETURN 'SAFETY_RETENTION_NOT_DUE'; END IF;
  SELECT "accountId" INTO owner_id FROM restricted_safety_state WHERE id=state_ref;
  IF owner_id IS NULL THEN RETURN 'SAFETY_STATE_GONE'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(owner_id::text,20400));
  IF ai012_safety_retention_held(owner_id,cutoff_at) THEN RETURN 'SAFETY_RETENTION_HELD'; END IF;

  DELETE FROM restricted_safety_event WHERE id IN (
    SELECT id FROM restricted_safety_event WHERE "accountId"=owner_id
      AND "expiresAt"<=cutoff_at AND "retentionPolicyVersion"='retention-policy-v1'
    ORDER BY "expiresAt",id LIMIT 50 FOR UPDATE SKIP LOCKED
  );
  DELETE FROM restricted_safety_decision WHERE id IN (
    SELECT id FROM restricted_safety_decision WHERE "accountId"=owner_id AND level='HIGH_RISK'
      AND "expiresAt"<=cutoff_at AND "retentionPolicyVersion"='retention-policy-v1'
    ORDER BY "expiresAt",id LIMIT 50 FOR UPDATE SKIP LOCKED
  );
  DELETE FROM restricted_safety_response_plan WHERE id IN (
    SELECT id FROM restricted_safety_response_plan WHERE "accountId"=owner_id
      AND "expiresAt"<=cutoff_at AND "retentionPolicyVersion"='retention-policy-v1'
    ORDER BY "expiresAt",id LIMIT 50 FOR UPDATE SKIP LOCKED
  );
  DELETE FROM restricted_recovery_command_receipt WHERE id IN (
    SELECT id FROM restricted_recovery_command_receipt WHERE "accountId"=owner_id
      AND "expiresAt"<=cutoff_at AND "retentionPolicyVersion"='retention-policy-v1'
    ORDER BY "expiresAt",id LIMIT 50 FOR UPDATE SKIP LOCKED
  );
  RETURN 'SAFETY_RETENTION_PROCESSED';
END;
$$;
