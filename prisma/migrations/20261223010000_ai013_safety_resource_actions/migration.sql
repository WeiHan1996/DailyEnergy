SET search_path TO daily_energy, public;

CREATE OR REPLACE FUNCTION "daily_energy"."increment_ai013_safety_resource_actions"(
  p_product_date DATE,
  p_environment TEXT,
  p_action_type TEXT,
  p_event_count BIGINT,
  p_generated_at TIMESTAMPTZ
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO daily_energy, pg_catalog
AS $$
BEGIN
  IF p_product_date IS NULL OR p_generated_at IS NULL OR
     p_environment IS NULL OR p_environment NOT IN ('DEV', 'TEST') OR
     p_action_type IS NULL OR p_action_type NOT IN ('CALL', 'OPEN_LINK', 'COPY', 'OTHER') OR
     p_event_count IS NULL OR p_event_count <> 10 THEN
    RAISE EXCEPTION 'AI013_SAFETY_ACTION_AGGREGATE_INVALID';
  END IF;

  INSERT INTO analytics_safety_daily_aggregate AS existing
    ("productDate", "environment", "eventName", "eventSchemaVersion",
     "dimension1Name", "dimension1Code", "eventCount", "aggregationRevision",
     "sourceContractVersion", "generatedAt", "expiresAt")
  VALUES (p_product_date, p_environment, 'safety_resource_action_aggregate', 1,
          'action_type', p_action_type, p_event_count, 1,
          's24-safety-resource-action-v1', p_generated_at,
          (p_product_date::timestamp AT TIME ZONE 'UTC') + INTERVAL '13 months')
  ON CONFLICT ON CONSTRAINT analytics_safety_daily_aggregate_key
  DO UPDATE SET "eventCount" = existing."eventCount" + EXCLUDED."eventCount",
                "generatedAt" = greatest(existing."generatedAt", EXCLUDED."generatedAt");
END;
$$;

ALTER FUNCTION daily_energy.increment_ai013_safety_resource_actions(DATE,TEXT,TEXT,BIGINT,TIMESTAMPTZ)
  OWNER TO daily_energy_owner;
REVOKE ALL ON FUNCTION daily_energy.increment_ai013_safety_resource_actions(DATE,TEXT,TEXT,BIGINT,TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION daily_energy.increment_ai013_safety_resource_actions(DATE,TEXT,TEXT,BIGINT,TIMESTAMPTZ) TO daily_energy_api;

-- Preserve independently accumulated, identity-free actions during batch recomputation.
DO $migration$
DECLARE
  original TEXT := pg_get_functiondef('daily_energy.rebuild_c015_analytics_date(date,date,text,bigint,timestamptz)'::regprocedure);
  needle TEXT := $query$DELETE FROM analytics_safety_daily_aggregate
   WHERE "productDate"=p_product_date AND "environment"=p_environment;$query$;
BEGIN
  IF (length(original) - length(replace(original, needle, ''))) <> length(needle) THEN
    RAISE EXCEPTION 'AI013_SAFETY_ACTION_REBUILD_BINDING_INVALID';
  END IF;
  EXECUTE replace(original, needle, rtrim(needle, ';') ||
    $clause$ AND "eventName" <> 'safety_resource_action_aggregate';$clause$);
END;
$migration$;
