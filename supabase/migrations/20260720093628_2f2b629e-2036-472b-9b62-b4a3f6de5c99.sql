
-- ============================================================
-- M10 — Shadow Mode & Cutover Tooling (ADR-015, ADR-019)
-- ============================================================

INSERT INTO platform.app_config(key, value) VALUES
  ('shadow.threshold.ingestion_accuracy_min', to_jsonb(0.98)),
  ('shadow.threshold.engine_parity_min',      to_jsonb(0.95)),
  ('shadow.threshold.min_school_days',        to_jsonb(10)),
  ('shadow.threshold.min_substitution_events', to_jsonb(20)),
  ('shadow.threshold.gen_p95_seconds',        to_jsonb(5)),
  ('shadow.threshold.ingest_p95_seconds',     to_jsonb(60)),
  ('shadow.threshold.err_5xx_rate_max',       to_jsonb(0.001)),
  ('shadow.threshold.notify_success_rate_min', to_jsonb(0.995)),
  ('shadow.post_cutover_window_days',         to_jsonb(14))
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS ops.shadow_runs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  session_id          uuid NOT NULL REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  orgunit_id          uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  arrangement_date    date NOT NULL,
  v1_reference        text NOT NULL,
  v2_run_id           uuid NOT NULL REFERENCES ops.arrangement_runs(id) ON DELETE RESTRICT,
  cells_v1            jsonb NOT NULL DEFAULT '[]'::jsonb,
  cells_v2            jsonb NOT NULL DEFAULT '[]'::jsonb,
  exact_match_count   integer NOT NULL DEFAULT 0 CHECK (exact_match_count >= 0),
  divergence_count    integer NOT NULL DEFAULT 0 CHECK (divergence_count >= 0),
  substitution_events integer NOT NULL DEFAULT 0 CHECK (substitution_events >= 0),
  telemetry           jsonb NOT NULL DEFAULT '{}'::jsonb,
  recorded_by         uuid REFERENCES identity.persons(id) ON DELETE SET NULL,
  correlation_id      uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ux_shadow_runs_day UNIQUE (session_id, orgunit_id, arrangement_date)
);
CREATE INDEX IF NOT EXISTS ix_shadow_runs_lookup
  ON ops.shadow_runs (tenant_id, orgunit_id, arrangement_date DESC);
GRANT SELECT ON ops.shadow_runs TO authenticated;
GRANT ALL    ON ops.shadow_runs TO service_role;
ALTER TABLE ops.shadow_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.shadow_runs FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shadow_runs_read ON ops.shadow_runs;
CREATE POLICY shadow_runs_read ON ops.shadow_runs
  FOR SELECT TO authenticated
  USING (platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'));

CREATE TABLE IF NOT EXISTS ops.shadow_divergences (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shadow_run_id    uuid NOT NULL REFERENCES ops.shadow_runs(id) ON DELETE CASCADE,
  tenant_id        uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id       uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  period           integer,
  class_key        text NOT NULL,
  v1_teacher_id    text,
  v2_teacher_id    text,
  category         text NOT NULL DEFAULT 'unclassified'
                   CHECK (category IN ('unclassified','v2_bug','v1_bug','ambiguity')),
  notes            text,
  classified_by    uuid REFERENCES identity.persons(id) ON DELETE SET NULL,
  classified_at    timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_shadow_divergences_run ON ops.shadow_divergences (shadow_run_id);
CREATE INDEX IF NOT EXISTS ix_shadow_divergences_category ON ops.shadow_divergences (tenant_id, orgunit_id, category);
GRANT SELECT ON ops.shadow_divergences TO authenticated;
GRANT ALL    ON ops.shadow_divergences TO service_role;
ALTER TABLE ops.shadow_divergences ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.shadow_divergences FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shadow_divergences_read ON ops.shadow_divergences;
CREATE POLICY shadow_divergences_read ON ops.shadow_divergences
  FOR SELECT TO authenticated
  USING (platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'));

CREATE TABLE IF NOT EXISTS ops.readiness_checks (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  session_id       uuid NOT NULL REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  orgunit_id       uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  item_key         text NOT NULL,
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','satisfied','waived')),
  evidence_ref     text,
  waiver_reason    text,
  updated_by       uuid REFERENCES identity.persons(id) ON DELETE SET NULL,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ux_readiness_checks UNIQUE (orgunit_id, session_id, item_key),
  CONSTRAINT ck_readiness_waived_reason
    CHECK (status <> 'waived' OR (waiver_reason IS NOT NULL AND length(waiver_reason) > 0))
);
GRANT SELECT ON ops.readiness_checks TO authenticated;
GRANT ALL    ON ops.readiness_checks TO service_role;
ALTER TABLE ops.readiness_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.readiness_checks FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS readiness_checks_read ON ops.readiness_checks;
CREATE POLICY readiness_checks_read ON ops.readiness_checks
  FOR SELECT TO authenticated
  USING (platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'));

CREATE TABLE IF NOT EXISTS ops.cutover_records (
  id                              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                       uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id                      uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id                      uuid NOT NULL REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  shadow_started_at               timestamptz NOT NULL,
  shadow_ended_at                 timestamptz NOT NULL,
  cutover_at                      timestamptz NOT NULL DEFAULT now(),
  gate_results                    jsonb NOT NULL,
  divergence_taxonomy_counts      jsonb NOT NULL,
  operational_telemetry_summary   jsonb NOT NULL DEFAULT '{}'::jsonb,
  administrator_signoff_ref       text  NOT NULL CHECK (length(administrator_signoff_ref) > 0),
  system_version                  text  NOT NULL,
  renderer_version                text  NOT NULL,
  operator_person_id              uuid  NOT NULL REFERENCES identity.persons(id) ON DELETE RESTRICT,
  operator_role_key               text  NOT NULL,
  post_cutover_window_ends_at     timestamptz NOT NULL,
  superseded_by                   uuid REFERENCES ops.cutover_records(id) ON DELETE SET NULL,
  correlation_id                  uuid,
  created_at                      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_cutover_records_lookup
  ON ops.cutover_records (tenant_id, orgunit_id, session_id, cutover_at DESC);

CREATE OR REPLACE FUNCTION ops.tg_cutover_records_immutable()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'cutover_records are append-only' USING ERRCODE = '22023';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id <> OLD.id
       OR NEW.tenant_id <> OLD.tenant_id
       OR NEW.orgunit_id <> OLD.orgunit_id
       OR NEW.session_id <> OLD.session_id
       OR NEW.shadow_started_at <> OLD.shadow_started_at
       OR NEW.shadow_ended_at   <> OLD.shadow_ended_at
       OR NEW.cutover_at <> OLD.cutover_at
       OR NEW.gate_results::text <> OLD.gate_results::text
       OR NEW.divergence_taxonomy_counts::text <> OLD.divergence_taxonomy_counts::text
       OR NEW.operational_telemetry_summary::text <> OLD.operational_telemetry_summary::text
       OR NEW.administrator_signoff_ref <> OLD.administrator_signoff_ref
       OR NEW.system_version <> OLD.system_version
       OR NEW.renderer_version <> OLD.renderer_version
       OR NEW.operator_person_id <> OLD.operator_person_id
       OR NEW.operator_role_key <> OLD.operator_role_key
       OR NEW.post_cutover_window_ends_at <> OLD.post_cutover_window_ends_at
       OR NEW.created_at <> OLD.created_at THEN
      RAISE EXCEPTION 'cutover_records fields are immutable (only superseded_by may change)'
        USING ERRCODE = '22023';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_cutover_records_immutable ON ops.cutover_records;
CREATE TRIGGER trg_cutover_records_immutable
  BEFORE UPDATE OR DELETE ON ops.cutover_records
  FOR EACH ROW EXECUTE FUNCTION ops.tg_cutover_records_immutable();

GRANT SELECT ON ops.cutover_records TO authenticated;
GRANT ALL    ON ops.cutover_records TO service_role;
ALTER TABLE ops.cutover_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.cutover_records FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cutover_records_read ON ops.cutover_records;
CREATE POLICY cutover_records_read ON ops.cutover_records
  FOR SELECT TO authenticated
  USING (platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'));

-- Capability grants
INSERT INTO platform.role_capabilities(role_key, capability_key) VALUES
  ('operator',      'shadow.record'),
  ('operator',      'shadow.classify'),
  ('operator',      'shadow.read'),
  ('operator',      'readiness.update'),
  ('operator',      'cutover.execute'),
  ('primary_admin', 'shadow.record'),
  ('primary_admin', 'shadow.classify'),
  ('primary_admin', 'shadow.read'),
  ('primary_admin', 'readiness.update'),
  ('primary_admin', 'cutover.execute'),
  ('admin',         'shadow.read')
ON CONFLICT DO NOTHING;

-- record_shadow_run
CREATE OR REPLACE FUNCTION ops.record_shadow_run(
  _session_id        uuid,
  _orgunit_id        uuid,
  _arrangement_date  date,
  _v1_reference      text,
  _v2_run_id         uuid,
  _cells_v1          jsonb,
  _cells_v2          jsonb,
  _telemetry         jsonb,
  _actor_person_id   uuid,
  _correlation_id    uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _tenant_id uuid;
  _run_id    uuid;
  _match     integer := 0;
  _divg      integer := 0;
  _subs      integer := 0;
  _v1_map    jsonb := '{}'::jsonb;
  _v2_map    jsonb := '{}'::jsonb;
  _keys      text[];
  _k         text;
  _v1t       text;
  _v2t       text;
BEGIN
  IF _cells_v1 IS NULL OR jsonb_typeof(_cells_v1) <> 'array' THEN
    RAISE EXCEPTION 'cells_v1 must be a JSON array' USING ERRCODE = '22023';
  END IF;
  IF _cells_v2 IS NULL OR jsonb_typeof(_cells_v2) <> 'array' THEN
    RAISE EXCEPTION 'cells_v2 must be a JSON array' USING ERRCODE = '22023';
  END IF;

  SELECT s.tenant_id INTO _tenant_id FROM academic.sessions s WHERE s.id = _session_id;
  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'session not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT jsonb_object_agg(
           format('%s|%s', (c->>'period'), (c->>'class_key')),
           coalesce(c->>'teacher_id','')
         )
    INTO _v1_map
    FROM jsonb_array_elements(_cells_v1) c;
  SELECT jsonb_object_agg(
           format('%s|%s', (c->>'period'), (c->>'class_key')),
           coalesce(c->>'teacher_id','')
         )
    INTO _v2_map
    FROM jsonb_array_elements(_cells_v2) c;
  _v1_map := coalesce(_v1_map, '{}'::jsonb);
  _v2_map := coalesce(_v2_map, '{}'::jsonb);

  SELECT array(SELECT DISTINCT k FROM (
    SELECT jsonb_object_keys(_v1_map) AS k
    UNION SELECT jsonb_object_keys(_v2_map)
  ) u) INTO _keys;

  INSERT INTO ops.shadow_runs (
    tenant_id, session_id, orgunit_id, arrangement_date,
    v1_reference, v2_run_id, cells_v1, cells_v2,
    exact_match_count, divergence_count, substitution_events, telemetry,
    recorded_by, correlation_id
  ) VALUES (
    _tenant_id, _session_id, _orgunit_id, _arrangement_date,
    _v1_reference, _v2_run_id, _cells_v1, _cells_v2,
    0, 0, 0, coalesce(_telemetry, '{}'::jsonb),
    _actor_person_id, _correlation_id
  )
  ON CONFLICT (session_id, orgunit_id, arrangement_date) DO UPDATE
    SET v1_reference   = EXCLUDED.v1_reference,
        v2_run_id      = EXCLUDED.v2_run_id,
        cells_v1       = EXCLUDED.cells_v1,
        cells_v2       = EXCLUDED.cells_v2,
        telemetry      = EXCLUDED.telemetry,
        recorded_by    = EXCLUDED.recorded_by,
        correlation_id = EXCLUDED.correlation_id,
        updated_at     = now()
    RETURNING id INTO _run_id;

  DELETE FROM ops.shadow_divergences WHERE shadow_run_id = _run_id;

  IF _keys IS NOT NULL THEN
    FOREACH _k IN ARRAY _keys LOOP
      _v1t := coalesce(_v1_map->>_k, '');
      _v2t := coalesce(_v2_map->>_k, '');
      IF _v1t <> '' OR _v2t <> '' THEN
        _subs := _subs + 1;
      END IF;
      IF _v1t = _v2t THEN
        _match := _match + 1;
      ELSE
        _divg := _divg + 1;
        INSERT INTO ops.shadow_divergences (
          shadow_run_id, tenant_id, orgunit_id,
          period, class_key, v1_teacher_id, v2_teacher_id
        ) VALUES (
          _run_id, _tenant_id, _orgunit_id,
          nullif(split_part(_k,'|',1),'')::int,
          split_part(_k,'|',2),
          nullif(_v1t,''), nullif(_v2t,'')
        );
      END IF;
    END LOOP;
  END IF;

  UPDATE ops.shadow_runs
     SET exact_match_count = _match,
         divergence_count  = _divg,
         substitution_events = _subs
   WHERE id = _run_id;

  RETURN _run_id;
END $$;
REVOKE ALL ON FUNCTION ops.record_shadow_run(uuid,uuid,date,text,uuid,jsonb,jsonb,jsonb,uuid,uuid) FROM public;
GRANT EXECUTE ON FUNCTION ops.record_shadow_run(uuid,uuid,date,text,uuid,jsonb,jsonb,jsonb,uuid,uuid) TO service_role;

-- classify_divergence
CREATE OR REPLACE FUNCTION ops.classify_divergence(
  _divergence_id  uuid,
  _category       text,
  _notes          text,
  _actor_person_id uuid
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _category NOT IN ('v2_bug','v1_bug','ambiguity') THEN
    RAISE EXCEPTION 'invalid category' USING ERRCODE = '22023';
  END IF;
  UPDATE ops.shadow_divergences
     SET category = _category,
         notes = _notes,
         classified_by = _actor_person_id,
         classified_at = now()
   WHERE id = _divergence_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'divergence not found' USING ERRCODE = 'P0002';
  END IF;
END $$;
REVOKE ALL ON FUNCTION ops.classify_divergence(uuid,text,text,uuid) FROM public;
GRANT EXECUTE ON FUNCTION ops.classify_divergence(uuid,text,text,uuid) TO service_role;

-- upsert_readiness_check
CREATE OR REPLACE FUNCTION ops.upsert_readiness_check(
  _orgunit_id    uuid,
  _session_id    uuid,
  _item_key      text,
  _status        text,
  _evidence_ref  text,
  _waiver_reason text,
  _actor_person_id uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _tenant_id uuid;
  _id        uuid;
BEGIN
  IF _status NOT IN ('pending','satisfied','waived') THEN
    RAISE EXCEPTION 'invalid status' USING ERRCODE = '22023';
  END IF;
  IF _status = 'waived' AND (_waiver_reason IS NULL OR length(_waiver_reason) = 0) THEN
    RAISE EXCEPTION 'waived items require a waiver_reason' USING ERRCODE = '22023';
  END IF;

  SELECT tenant_id INTO _tenant_id FROM academic.sessions WHERE id = _session_id;
  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'session not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO ops.readiness_checks (
    tenant_id, session_id, orgunit_id, item_key, status,
    evidence_ref, waiver_reason, updated_by
  ) VALUES (
    _tenant_id, _session_id, _orgunit_id, _item_key, _status,
    _evidence_ref, _waiver_reason, _actor_person_id
  )
  ON CONFLICT (orgunit_id, session_id, item_key) DO UPDATE
    SET status        = EXCLUDED.status,
        evidence_ref  = EXCLUDED.evidence_ref,
        waiver_reason = EXCLUDED.waiver_reason,
        updated_by    = EXCLUDED.updated_by,
        updated_at    = now()
  RETURNING id INTO _id;

  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION ops.upsert_readiness_check(uuid,uuid,text,text,text,text,uuid) FROM public;
GRANT EXECUTE ON FUNCTION ops.upsert_readiness_check(uuid,uuid,text,text,text,text,uuid) TO service_role;

-- Helper to read numeric app_config safely
CREATE OR REPLACE FUNCTION ops._cfg_numeric(_k text)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (value #>> '{}')::numeric FROM platform.app_config WHERE key = _k
$$;
REVOKE ALL ON FUNCTION ops._cfg_numeric(text) FROM public;
GRANT EXECUTE ON FUNCTION ops._cfg_numeric(text) TO service_role;

-- evaluate_cutover_gates
CREATE OR REPLACE FUNCTION ops.evaluate_cutover_gates(
  _orgunit_id uuid,
  _session_id uuid,
  _administrator_signoff_ref text
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _t_ing numeric; _t_par numeric; _t_days numeric; _t_subs numeric;
  _t_gen numeric; _t_ingp numeric; _t_err numeric; _t_notify numeric;
  _match_total integer; _sub_total integer; _day_count integer;
  _match_rate numeric; _v2_bug_open integer; _iso_fail integer;
  _gen_p95 numeric; _ingest_p95 numeric; _err_rate numeric; _notify_rate numeric;
  _ing_accuracy numeric; _pending integer;
BEGIN
  _t_ing    := ops._cfg_numeric('shadow.threshold.ingestion_accuracy_min');
  _t_par    := ops._cfg_numeric('shadow.threshold.engine_parity_min');
  _t_days   := ops._cfg_numeric('shadow.threshold.min_school_days');
  _t_subs   := ops._cfg_numeric('shadow.threshold.min_substitution_events');
  _t_gen    := ops._cfg_numeric('shadow.threshold.gen_p95_seconds');
  _t_ingp   := ops._cfg_numeric('shadow.threshold.ingest_p95_seconds');
  _t_err    := ops._cfg_numeric('shadow.threshold.err_5xx_rate_max');
  _t_notify := ops._cfg_numeric('shadow.threshold.notify_success_rate_min');

  SELECT coalesce(sum(exact_match_count),0),
         coalesce(sum(substitution_events),0),
         count(*)
    INTO _match_total, _sub_total, _day_count
    FROM ops.shadow_runs
   WHERE session_id = _session_id AND orgunit_id = _orgunit_id;

  _match_rate := CASE WHEN _sub_total > 0 THEN _match_total::numeric / _sub_total ELSE 0 END;

  SELECT count(*) INTO _v2_bug_open
    FROM ops.shadow_divergences d
    JOIN ops.shadow_runs r ON r.id = d.shadow_run_id
   WHERE r.session_id = _session_id AND r.orgunit_id = _orgunit_id
     AND d.category = 'v2_bug';

  SELECT
    coalesce(percentile_disc(0.95) WITHIN GROUP (ORDER BY (telemetry->>'gen_ms')::numeric)/1000.0, 0),
    coalesce(percentile_disc(0.95) WITHIN GROUP (ORDER BY (telemetry->>'ingest_ms')::numeric)/1000.0, 0),
    coalesce(avg((telemetry->>'err_5xx_rate')::numeric), 0),
    coalesce(avg((telemetry->>'notify_success_rate')::numeric), 1)
   INTO _gen_p95, _ingest_p95, _err_rate, _notify_rate
   FROM ops.shadow_runs
  WHERE session_id = _session_id AND orgunit_id = _orgunit_id;

  SELECT coalesce(avg((telemetry->>'ingestion_accuracy')::numeric), 0)
    INTO _ing_accuracy
    FROM ops.shadow_runs
   WHERE session_id = _session_id AND orgunit_id = _orgunit_id;

  SELECT count(*) INTO _iso_fail
    FROM audit.events e
   WHERE e.event_type = 'isolation.test_failed'
     AND e.tenant_id = (SELECT tenant_id FROM academic.sessions WHERE id = _session_id);

  SELECT count(*) INTO _pending
    FROM ops.readiness_checks
   WHERE session_id = _session_id AND orgunit_id = _orgunit_id
     AND status = 'pending';

  RETURN jsonb_build_object(
    'G1_ingestion_accuracy', jsonb_build_object(
      'pass', _ing_accuracy >= _t_ing,
      'measured', _ing_accuracy, 'threshold', _t_ing
    ),
    'G2_engine_parity', jsonb_build_object(
      'pass', _match_rate >= _t_par AND _v2_bug_open = 0
              AND _day_count >= _t_days AND _sub_total >= _t_subs,
      'exact_match_rate', _match_rate, 'threshold', _t_par,
      'v2_bug_open', _v2_bug_open,
      'school_days', _day_count, 'substitution_events', _sub_total,
      'min_school_days', _t_days, 'min_substitution_events', _t_subs
    ),
    'G3_isolation', jsonb_build_object(
      'pass', _iso_fail = 0, 'failures', _iso_fail
    ),
    'G4_operational_telemetry', jsonb_build_object(
      'pass', _gen_p95 <= _t_gen AND _ingest_p95 <= _t_ingp
              AND _err_rate <= _t_err AND _notify_rate >= _t_notify,
      'gen_p95_seconds', _gen_p95, 'ingest_p95_seconds', _ingest_p95,
      'err_5xx_rate', _err_rate, 'notify_success_rate', _notify_rate,
      'gen_p95_threshold', _t_gen, 'ingest_p95_threshold', _t_ingp,
      'err_5xx_threshold', _t_err, 'notify_success_threshold', _t_notify
    ),
    'G5_readiness', jsonb_build_object(
      'pass', _pending = 0, 'pending_items', _pending
    ),
    'G6_administrator_signoff', jsonb_build_object(
      'pass', _administrator_signoff_ref IS NOT NULL AND length(_administrator_signoff_ref) > 0,
      'signoff_ref', _administrator_signoff_ref
    )
  );
END $$;
REVOKE ALL ON FUNCTION ops.evaluate_cutover_gates(uuid,uuid,text) FROM public;
GRANT EXECUTE ON FUNCTION ops.evaluate_cutover_gates(uuid,uuid,text) TO service_role;

-- record_cutover
CREATE OR REPLACE FUNCTION ops.record_cutover(
  _orgunit_id                uuid,
  _session_id                uuid,
  _administrator_signoff_ref text,
  _shadow_started_at         timestamptz,
  _operator_person_id        uuid,
  _operator_role_key         text,
  _system_version            text,
  _renderer_version          text,
  _correlation_id            uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _tenant_id uuid;
  _gates     jsonb;
  _all_pass  boolean;
  _window_days integer;
  _tax       jsonb;
  _tele      jsonb;
  _id        uuid;
BEGIN
  SELECT tenant_id INTO _tenant_id FROM academic.sessions WHERE id = _session_id;
  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'session not found' USING ERRCODE = 'P0002';
  END IF;

  _gates := ops.evaluate_cutover_gates(_orgunit_id, _session_id, _administrator_signoff_ref);

  SELECT bool_and((v->>'pass')::boolean)
    INTO _all_pass
    FROM jsonb_each(_gates) AS t(k,v);

  IF NOT coalesce(_all_pass, false) THEN
    RAISE EXCEPTION 'cutover gates failed: %', _gates::text USING ERRCODE = '22023';
  END IF;

  SELECT jsonb_build_object(
    'v2_bug', count(*) FILTER (WHERE d.category='v2_bug'),
    'v1_bug', count(*) FILTER (WHERE d.category='v1_bug'),
    'ambiguity', count(*) FILTER (WHERE d.category='ambiguity'),
    'unclassified', count(*) FILTER (WHERE d.category='unclassified')
  ) INTO _tax
    FROM ops.shadow_divergences d
    JOIN ops.shadow_runs r ON r.id = d.shadow_run_id
   WHERE r.session_id = _session_id AND r.orgunit_id = _orgunit_id;
  _tax := coalesce(_tax, '{"v2_bug":0,"v1_bug":0,"ambiguity":0,"unclassified":0}'::jsonb);

  _tele := jsonb_build_object(
    'gen_p95_seconds',    _gates->'G4_operational_telemetry'->'gen_p95_seconds',
    'ingest_p95_seconds', _gates->'G4_operational_telemetry'->'ingest_p95_seconds',
    'err_5xx_rate',       _gates->'G4_operational_telemetry'->'err_5xx_rate',
    'notify_success_rate',_gates->'G4_operational_telemetry'->'notify_success_rate'
  );

  _window_days := coalesce(ops._cfg_numeric('shadow.post_cutover_window_days')::int, 14);

  INSERT INTO ops.cutover_records (
    tenant_id, orgunit_id, session_id,
    shadow_started_at, shadow_ended_at,
    gate_results, divergence_taxonomy_counts, operational_telemetry_summary,
    administrator_signoff_ref, system_version, renderer_version,
    operator_person_id, operator_role_key,
    post_cutover_window_ends_at, correlation_id
  ) VALUES (
    _tenant_id, _orgunit_id, _session_id,
    _shadow_started_at, now(),
    _gates, _tax, _tele,
    _administrator_signoff_ref, _system_version, _renderer_version,
    _operator_person_id, _operator_role_key,
    now() + make_interval(days => _window_days), _correlation_id
  ) RETURNING id INTO _id;

  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION ops.record_cutover(uuid,uuid,text,timestamptz,uuid,text,text,text,uuid) FROM public;
GRANT EXECUTE ON FUNCTION ops.record_cutover(uuid,uuid,text,timestamptz,uuid,text,text,text,uuid) TO service_role;

-- Read views
CREATE OR REPLACE VIEW api_read.v_shadow_parity_summary
WITH (security_invoker = true) AS
SELECT
  r.tenant_id,
  r.session_id,
  r.orgunit_id,
  count(*)                                     AS school_days,
  coalesce(sum(r.exact_match_count),0)         AS exact_match_total,
  coalesce(sum(r.substitution_events),0)       AS substitution_events_total,
  coalesce(sum(r.divergence_count),0)          AS divergence_total,
  CASE WHEN sum(r.substitution_events) > 0
       THEN sum(r.exact_match_count)::numeric / sum(r.substitution_events)
       ELSE NULL END                           AS exact_match_rate,
  (SELECT count(*) FROM ops.shadow_divergences d
     JOIN ops.shadow_runs r2 ON r2.id = d.shadow_run_id
    WHERE r2.session_id = r.session_id AND r2.orgunit_id = r.orgunit_id
      AND d.category='v2_bug')                 AS v2_bug_open,
  max(r.updated_at)                            AS last_updated
FROM ops.shadow_runs r
GROUP BY r.tenant_id, r.session_id, r.orgunit_id;
GRANT SELECT ON api_read.v_shadow_parity_summary TO authenticated;

CREATE OR REPLACE VIEW api_read.v_cutover_records
WITH (security_invoker = true) AS
SELECT id, tenant_id, orgunit_id, session_id,
       shadow_started_at, shadow_ended_at, cutover_at,
       gate_results, divergence_taxonomy_counts, operational_telemetry_summary,
       administrator_signoff_ref, system_version, renderer_version,
       operator_person_id, operator_role_key,
       post_cutover_window_ends_at, superseded_by, created_at
FROM ops.cutover_records;
GRANT SELECT ON api_read.v_cutover_records TO authenticated;
