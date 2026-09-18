
-- ============================================================
-- M9 — Export & Notifications substrate
-- ============================================================

-- 1) platform.app_config -------------------------------------------------
CREATE TABLE IF NOT EXISTS platform.app_config (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid REFERENCES identity.persons(id) ON DELETE SET NULL
);
GRANT SELECT ON platform.app_config TO authenticated;
GRANT ALL    ON platform.app_config TO service_role;
ALTER TABLE platform.app_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS app_config_read ON platform.app_config;
CREATE POLICY app_config_read ON platform.app_config
  FOR SELECT TO authenticated USING (true);

INSERT INTO platform.app_config(key, value) VALUES
  ('export.retention_days', to_jsonb(90)),
  ('export.signed_url_ttl_seconds', to_jsonb(900))
ON CONFLICT (key) DO NOTHING;

-- 2) ops.arrangement_exports --------------------------------------------
CREATE TABLE IF NOT EXISTS ops.arrangement_exports (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id                uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  run_id                    uuid NOT NULL REFERENCES ops.arrangement_runs(id) ON DELETE RESTRICT,
  arrangement_id            uuid REFERENCES ops.arrangements(id) ON DELETE SET NULL,
  layout_version            text NOT NULL,
  renderer_version          text NOT NULL,
  input_hash                text NOT NULL,
  branding_snapshot_hash    text NOT NULL,
  branding_snapshot         jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_hash               text NOT NULL,
  storage_bucket            text NOT NULL DEFAULT 'exports',
  storage_path              text NOT NULL,
  content_type              text NOT NULL DEFAULT 'application/pdf',
  content_encoding          text,
  byte_size                 integer NOT NULL CHECK (byte_size >= 0),
  dedupe_status             text NOT NULL CHECK (dedupe_status IN ('fresh','deduped')),
  generated_by              uuid REFERENCES identity.persons(id) ON DELETE SET NULL,
  correlation_id            uuid,
  created_at                timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ux_arrangement_exports_dedupe
    UNIQUE (run_id, layout_version, renderer_version, input_hash)
);
CREATE INDEX IF NOT EXISTS ix_arrangement_exports_lookup
  ON ops.arrangement_exports (tenant_id, orgunit_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_arrangement_exports_no_update ON ops.arrangement_exports;
CREATE TRIGGER trg_arrangement_exports_no_update BEFORE UPDATE ON ops.arrangement_exports
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();
DROP TRIGGER IF EXISTS trg_arrangement_exports_no_delete ON ops.arrangement_exports;
CREATE TRIGGER trg_arrangement_exports_no_delete BEFORE DELETE ON ops.arrangement_exports
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_delete();

GRANT SELECT ON ops.arrangement_exports TO authenticated;
GRANT ALL    ON ops.arrangement_exports TO service_role;
ALTER TABLE ops.arrangement_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.arrangement_exports FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS arrangement_exports_read ON ops.arrangement_exports;
CREATE POLICY arrangement_exports_read ON ops.arrangement_exports
  FOR SELECT TO authenticated
  USING (platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'));

-- Inserts happen only through ops.record_export (SECURITY DEFINER); no INSERT policy.

-- 3) ops.notifications --------------------------------------------------
CREATE TABLE IF NOT EXISTS ops.notifications (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id            uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  recipient_person_id  uuid NOT NULL REFERENCES identity.persons(id) ON DELETE CASCADE,
  kind                 text NOT NULL,
  subject              text NOT NULL,
  body_md              text NOT NULL DEFAULT '',
  payload              jsonb NOT NULL DEFAULT '{}'::jsonb,
  channel              text NOT NULL DEFAULT 'in_app'
                       CHECK (channel IN ('in_app','email','sms')),
  state                text NOT NULL DEFAULT 'unread'
                       CHECK (state IN ('unread','read','dismissed')),
  dedupe_key           text NOT NULL,
  correlation_id       uuid,
  created_at           timestamptz NOT NULL DEFAULT now(),
  read_at              timestamptz,
  CONSTRAINT ux_notifications_dedupe UNIQUE (recipient_person_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS ix_notifications_recipient
  ON ops.notifications (recipient_person_id, created_at DESC);

GRANT SELECT, UPDATE ON ops.notifications TO authenticated;
GRANT ALL            ON ops.notifications TO service_role;
ALTER TABLE ops.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.notifications FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_read_own ON ops.notifications;
CREATE POLICY notifications_read_own ON ops.notifications
  FOR SELECT TO authenticated
  USING (recipient_person_id = platform.resolve_person(auth.uid())
         OR platform.has_tenant_membership(auth.uid(), tenant_id));

DROP POLICY IF EXISTS notifications_update_own ON ops.notifications;
CREATE POLICY notifications_update_own ON ops.notifications
  FOR UPDATE TO authenticated
  USING (recipient_person_id = platform.resolve_person(auth.uid()))
  WITH CHECK (recipient_person_id = platform.resolve_person(auth.uid()));

-- 4) RPC: ops.record_export ---------------------------------------------
CREATE OR REPLACE FUNCTION ops.record_export(
  _tenant_id              uuid,
  _orgunit_id             uuid,
  _run_id                 uuid,
  _arrangement_id         uuid,
  _layout_version         text,
  _renderer_version       text,
  _input_hash             text,
  _branding_snapshot_hash text,
  _branding_snapshot      jsonb,
  _output_hash            text,
  _storage_path           text,
  _content_type           text,
  _content_encoding       text,
  _byte_size              integer,
  _generated_by           uuid,
  _correlation_id         uuid
) RETURNS TABLE (id uuid, dedupe_status text, storage_path text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ops, public, pg_temp AS $$
DECLARE
  v_id     uuid;
  v_status text;
  v_path   text;
BEGIN
  SELECT ae.id, 'deduped', ae.storage_path INTO v_id, v_status, v_path
  FROM ops.arrangement_exports ae
  WHERE ae.run_id = _run_id
    AND ae.layout_version = _layout_version
    AND ae.renderer_version = _renderer_version
    AND ae.input_hash = _input_hash
  LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO ops.arrangement_exports (
      tenant_id, orgunit_id, run_id, arrangement_id,
      layout_version, renderer_version, input_hash,
      branding_snapshot_hash, branding_snapshot,
      output_hash, storage_path, content_type, content_encoding,
      byte_size, dedupe_status, generated_by, correlation_id
    ) VALUES (
      _tenant_id, _orgunit_id, _run_id, _arrangement_id,
      _layout_version, _renderer_version, _input_hash,
      _branding_snapshot_hash, COALESCE(_branding_snapshot,'{}'::jsonb),
      _output_hash, _storage_path, COALESCE(_content_type,'application/pdf'), _content_encoding,
      _byte_size, 'fresh', _generated_by, _correlation_id
    ) RETURNING ops.arrangement_exports.id, ops.arrangement_exports.dedupe_status,
                ops.arrangement_exports.storage_path
      INTO v_id, v_status, v_path;
  END IF;

  RETURN QUERY SELECT v_id, v_status, v_path;
END $$;
REVOKE ALL ON FUNCTION ops.record_export(uuid,uuid,uuid,uuid,text,text,text,text,jsonb,text,text,text,text,integer,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.record_export(uuid,uuid,uuid,uuid,text,text,text,text,jsonb,text,text,text,text,integer,uuid,uuid) TO service_role;

-- 5) RPC: ops.enqueue_notification --------------------------------------
CREATE OR REPLACE FUNCTION ops.enqueue_notification(
  _tenant_id           uuid,
  _recipient_person_id uuid,
  _kind                text,
  _subject             text,
  _body_md             text,
  _payload             jsonb,
  _channel             text,
  _dedupe_key          text,
  _correlation_id      uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ops, public, pg_temp AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO ops.notifications (
    tenant_id, recipient_person_id, kind, subject, body_md,
    payload, channel, dedupe_key, correlation_id
  ) VALUES (
    _tenant_id, _recipient_person_id, _kind, _subject, COALESCE(_body_md,''),
    COALESCE(_payload,'{}'::jsonb), COALESCE(_channel,'in_app'),
    _dedupe_key, _correlation_id
  )
  ON CONFLICT (recipient_person_id, dedupe_key) DO UPDATE SET dedupe_key = EXCLUDED.dedupe_key
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION ops.enqueue_notification(uuid,uuid,text,text,text,jsonb,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.enqueue_notification(uuid,uuid,text,text,text,jsonb,text,text,uuid) TO service_role;

-- 6) Read views ---------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_arrangement_exports
WITH (security_invoker = true) AS
SELECT
  ae.id, ae.tenant_id, ae.orgunit_id, ae.run_id, ae.arrangement_id,
  ae.layout_version, ae.renderer_version, ae.input_hash,
  ae.branding_snapshot_hash, ae.output_hash,
  ae.storage_bucket, ae.storage_path,
  ae.content_type, ae.content_encoding, ae.byte_size,
  ae.dedupe_status, ae.generated_by, ae.correlation_id, ae.created_at
FROM ops.arrangement_exports ae;
GRANT SELECT ON api_read.v_arrangement_exports TO authenticated;

CREATE OR REPLACE VIEW api_read.v_notifications_self
WITH (security_invoker = true) AS
SELECT
  n.id, n.tenant_id, n.recipient_person_id, n.kind, n.subject, n.body_md,
  n.payload, n.channel, n.state, n.dedupe_key, n.correlation_id,
  n.created_at, n.read_at
FROM ops.notifications n
WHERE n.recipient_person_id = platform.resolve_person(auth.uid());
GRANT SELECT ON api_read.v_notifications_self TO authenticated;

-- 7) Capabilities -------------------------------------------------------
INSERT INTO platform.role_capabilities (role_key, capability_key) VALUES
  ('platform_operator', 'arrangement.export'),
  ('platform_operator', 'notification.read.self'),
  ('tenant_admin',      'arrangement.export'),
  ('tenant_admin',      'notification.read.self'),
  ('teacher',           'notification.read.self')
ON CONFLICT DO NOTHING;
