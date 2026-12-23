SET search_path TO "daily_energy", pg_catalog;

-- Called only under the account fence. Existing Daily cancellation uses that
-- same fence. Never change a delivered notification or a published result.
CREATE OR REPLACE FUNCTION "daily_energy"."ai012_suppress_safety_work"(owner_id uuid, triggered_at timestamptz)
RETURNS void LANGUAGE sql SET search_path = "daily_energy", pg_catalog AS $$
  UPDATE app_weekly_summary_intent intent
    SET state='CANCELLED',revision=intent.revision+1,
        "terminalReasonCode"='SAFETY_OVERLAY_ACTIVE',"updatedAt"=GREATEST(intent."updatedAt",triggered_at)
    FROM app_weekly_window origin
    WHERE origin.id=intent."windowId" AND origin."accountId"=owner_id
      AND intent.state IN ('QUEUED','RUNNING','FALLBACK_RUNNING','RETRYABLE_FAILED');
  UPDATE app_notification_intent
    SET state='SUPPRESSED',"terminalAt"=GREATEST("updatedAt",triggered_at),
        "updatedAt"=GREATEST("updatedAt",triggered_at),
        "retentionAnchorAt"=GREATEST("updatedAt",triggered_at),
        "expiresAt"=GREATEST("updatedAt",triggered_at)+interval '840 hours'
    WHERE "accountId"=owner_id AND state='SCHEDULED';
$$;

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
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "ai012_safety_transition"
AFTER INSERT OR UPDATE OF state ON restricted_safety_state
FOR EACH ROW EXECUTE FUNCTION ai012_safety_transition();

CREATE OR REPLACE FUNCTION "daily_energy"."execute_ai012_safety_suppression"(state_ref uuid, event_revision integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = "daily_energy", pg_catalog AS $$
DECLARE owner_id uuid; activated_at timestamptz;
BEGIN
  SELECT "accountId" INTO owner_id FROM restricted_safety_state WHERE id=state_ref;
  IF owner_id IS NULL THEN RETURN 'SAFETY_EVENT_GONE'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(owner_id::text,20400));
  SELECT "updatedAt" INTO activated_at FROM restricted_safety_state
    WHERE id=state_ref AND revision=event_revision AND state='ACTIVE';
  IF activated_at IS NULL THEN RETURN 'SAFETY_EVENT_GONE'; END IF;
  PERFORM ai012_suppress_safety_work(owner_id,activated_at);
  RETURN 'SAFETY_WORK_SUPPRESSED';
END;
$$;

CREATE OR REPLACE FUNCTION "daily_energy"."ai012_safety_retention_held"(owner_id uuid, checked_at timestamptz)
RETURNS boolean LANGUAGE sql STABLE SET search_path = "daily_energy", pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1 FROM restricted_legal_hold hold
    JOIN app_user_account owner ON owner."ownerScopeToken"=hold."blindedSubjectToken"
    WHERE owner.id=owner_id AND hold.state='ACTIVE' AND hold."releasedAt" IS NULL
      AND hold."startedAt"<=checked_at AND hold."endsAt">checked_at
      AND hold."scopeCode" IN ('ACCOUNT','SAFETY')
  );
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
  RETURN 'SAFETY_RETENTION_PROCESSED';
END;
$$;

REVOKE ALL ON FUNCTION ai012_suppress_safety_work(uuid,timestamptz), ai012_safety_transition(),
  ai012_safety_retention_held(uuid,timestamptz), execute_ai012_safety_suppression(uuid,integer),
  list_ai012_safety_retention_due(timestamptz,integer), execute_ai012_safety_retention(uuid,timestamptz)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION execute_ai012_safety_suppression(uuid,integer) TO daily_energy_background;
GRANT EXECUTE ON FUNCTION list_ai012_safety_retention_due(timestamptz,integer),
  execute_ai012_safety_retention(uuid,timestamptz) TO daily_energy_deletion;

-- Runtime catalogs are read-only. Previously inherited worker INSERT/DELETE
-- grants also allowed an ordinary worker to replace a vetted resource row.
REVOKE SELECT, INSERT, UPDATE, DELETE ON system_safety_resource_entry
  FROM daily_energy_api, daily_energy_interactive, daily_energy_background;
