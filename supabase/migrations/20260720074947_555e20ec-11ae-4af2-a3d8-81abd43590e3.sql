-- ============================================================
-- M3 — Session Lifecycle API: capabilities catalog + audit.record_event
-- ============================================================

-- 1) Capabilities catalog ------------------------------------------------
CREATE TABLE IF NOT EXISTS platform.role_capabilities (
  role_key        text NOT NULL,
  capability_key  text NOT NULL,
  granted_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_key, capability_key)
);

GRANT SELECT ON platform.role_capabilities TO authenticated;
GRANT ALL    ON platform.role_capabilities TO service_role;

ALTER TABLE platform.role_capabilities ENABLE ROW LEVEL SECURITY;

CREATE POLICY role_capabilities_read
  ON platform.role_capabilities FOR SELECT TO authenticated USING (true);

-- Writes only via service_role (no policy for authenticated).

COMMENT ON TABLE platform.role_capabilities IS
  'M3: fine-grained capability keys per role. Enforced by Edge Function withContext.requireCapabilities as defense in depth over RLS/SECURITY DEFINER RPCs.';

-- Seed rows
INSERT INTO platform.role_capabilities (role_key, capability_key) VALUES
  ('platform_operator', 'session.rollover.execute'),
  ('platform_operator', 'session.rollover.rollback'),
  ('tenant_admin',      'session.rollover.execute'),
  ('tenant_admin',      'session.rollover.rollback')
ON CONFLICT DO NOTHING;

-- 2) audit.record_event -------------------------------------------------
-- Column mapping from application shape → audit.events:
--   event_type      → event_kind
--   action          → event_subkind
--   aggregate_type  → entity_schema.entity_table  (split on '.')
--   aggregate_id    → entity_id
--   stream_key      = 'tenant:'||tenant_id||':'||to_char(now(),'YYYY-MM')

CREATE OR REPLACE FUNCTION audit.record_event(
  _tenant_id         uuid,
  _actor_person_id   uuid,
  _session_id        uuid,
  _correlation_id    uuid,
  _event_type        text,
  _aggregate_type    text,
  _aggregate_id      uuid,
  _action            text,
  _payload           jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = audit, public, pg_temp
AS $$
DECLARE
  _id uuid := gen_random_uuid();
  _schema text;
  _table  text;
  _stream text;
BEGIN
  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'audit.record_event: tenant_id required' USING ERRCODE='22023';
  END IF;
  IF _actor_person_id IS NULL THEN
    RAISE EXCEPTION 'audit.record_event: actor_person_id required' USING ERRCODE='22023';
  END IF;
  IF _event_type IS NULL OR _action IS NULL OR _aggregate_type IS NULL THEN
    RAISE EXCEPTION 'audit.record_event: event_type, action, aggregate_type required' USING ERRCODE='22023';
  END IF;

  IF position('.' IN _aggregate_type) > 0 THEN
    _schema := split_part(_aggregate_type, '.', 1);
    _table  := split_part(_aggregate_type, '.', 2);
  ELSE
    _schema := 'public';
    _table  := _aggregate_type;
  END IF;

  _stream := 'tenant:'||_tenant_id::text||':'||to_char(now() AT TIME ZONE 'UTC','YYYY-MM');

  INSERT INTO audit.events(
    id, tenant_id, session_id,
    actor_person_id, actor_kind,
    event_kind, event_subkind,
    entity_schema, entity_table, entity_id,
    correlation_id, stream_key,
    occurred_at, payload
  ) VALUES (
    _id, _tenant_id, _session_id,
    _actor_person_id, 'user',
    _event_type, _action,
    _schema, _table, _aggregate_id,
    COALESCE(_correlation_id, gen_random_uuid()), _stream,
    now(), COALESCE(_payload, '{}'::jsonb)
  );

  RETURN _id;
END;
$$;

REVOKE ALL ON FUNCTION audit.record_event(uuid,uuid,uuid,uuid,text,text,uuid,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION audit.record_event(uuid,uuid,uuid,uuid,text,text,uuid,text,jsonb) TO authenticated, service_role;

COMMENT ON FUNCTION audit.record_event(uuid,uuid,uuid,uuid,text,text,uuid,text,jsonb) IS
  'M3: single append-only audit write path used by Edge Functions. Monotonic sequence assigned by audit.tg_events_assign_sequence.';
