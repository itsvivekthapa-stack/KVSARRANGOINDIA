
-- 1. Additive columns on ops.arrangement_runs
ALTER TABLE ops.arrangement_runs
  ADD COLUMN IF NOT EXISTS seed             text,
  ADD COLUMN IF NOT EXISTS input_snapshot   jsonb,
  ADD COLUMN IF NOT EXISTS output_hash      text,
  ADD COLUMN IF NOT EXISTS diagnostics      jsonb,
  ADD COLUMN IF NOT EXISTS status           text NOT NULL DEFAULT 'succeeded';

-- 2. Reproducibility immutability trigger
CREATE OR REPLACE FUNCTION ops.tg_run_reproducibility_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.input_hash IS NOT NULL AND NEW.input_hash IS DISTINCT FROM OLD.input_hash THEN
      RAISE EXCEPTION 'input_hash is immutable once set' USING ERRCODE = '55006';
    END IF;
    IF OLD.output_hash IS NOT NULL AND NEW.output_hash IS DISTINCT FROM OLD.output_hash THEN
      RAISE EXCEPTION 'output_hash is immutable once set' USING ERRCODE = '55006';
    END IF;
    IF OLD.input_snapshot IS NOT NULL AND NEW.input_snapshot IS DISTINCT FROM OLD.input_snapshot THEN
      RAISE EXCEPTION 'input_snapshot is immutable once set' USING ERRCODE = '55006';
    END IF;
    IF OLD.seed IS NOT NULL AND NEW.seed IS DISTINCT FROM OLD.seed THEN
      RAISE EXCEPTION 'seed is immutable once set' USING ERRCODE = '55006';
    END IF;
    IF OLD.engine_version IS NOT NULL AND NEW.engine_version IS DISTINCT FROM OLD.engine_version THEN
      RAISE EXCEPTION 'engine_version is immutable once set' USING ERRCODE = '55006';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tg_run_reproducibility_immutable ON ops.arrangement_runs;
CREATE TRIGGER tg_run_reproducibility_immutable
  BEFORE UPDATE ON ops.arrangement_runs
  FOR EACH ROW EXECUTE FUNCTION ops.tg_run_reproducibility_immutable();

-- 3. Capability keys
INSERT INTO platform.role_capabilities(role_key, capability_key) VALUES
  ('tenant_admin',     'arrangement.draft.generate'),
  ('platform_operator','arrangement.draft.generate'),
  ('tenant_admin',     'arrangement.draft.read'),
  ('platform_operator','arrangement.draft.read'),
  ('reviewer',         'arrangement.draft.read')
ON CONFLICT DO NOTHING;

-- 4. SECURITY DEFINER RPCs
CREATE OR REPLACE FUNCTION ops.begin_arrangement_run(
  _session_id       uuid,
  _orgunit_id       uuid,
  _arrangement_date date,
  _day_label        text,
  _period_count     int,
  _seed             text,
  _input_snapshot   jsonb,
  _input_hash       text,
  _engine_version   text,
  _correlation_id   uuid,
  _actor_person_id  uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tenant_id uuid;
  _state     text;
  _run_id    uuid;
BEGIN
  SELECT tenant_id, state::text
    INTO _tenant_id, _state
    FROM academic.sessions
   WHERE id = _session_id;

  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'session % not found', _session_id USING ERRCODE = 'P0002';
  END IF;
  IF _state NOT IN ('active','closing') THEN
    RAISE EXCEPTION 'session % not mutable (state=%)', _session_id, _state USING ERRCODE = '55000';
  END IF;

  INSERT INTO ops.arrangement_runs(
    tenant_id, orgunit_id, session_id,
    arrangement_date, day_label, period_count,
    input_hash, engine_version, seed, input_snapshot,
    cells, assignments,
    generated_by, correlation_id, status
  ) VALUES (
    _tenant_id, _orgunit_id, _session_id,
    _arrangement_date, _day_label, _period_count,
    _input_hash, _engine_version, _seed, _input_snapshot,
    '[]'::jsonb, '[]'::jsonb,
    _actor_person_id, _correlation_id, 'running'
  ) RETURNING id INTO _run_id;

  RETURN _run_id;
END;
$$;

CREATE OR REPLACE FUNCTION ops.record_arrangement_draft(
  _run_id       uuid,
  _cells        jsonb,
  _assignments  jsonb,
  _output_hash  text,
  _diagnostics  jsonb,
  _draft_rows   jsonb
) RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _run       ops.arrangement_runs%ROWTYPE;
  _row       jsonb;
  _inserted  int := 0;
BEGIN
  SELECT * INTO _run FROM ops.arrangement_runs WHERE id = _run_id FOR UPDATE;
  IF _run.id IS NULL THEN
    RAISE EXCEPTION 'run % not found', _run_id USING ERRCODE = 'P0002';
  END IF;
  IF _run.status <> 'running' THEN
    RAISE EXCEPTION 'run % is not running (status=%)', _run_id, _run.status USING ERRCODE = '55000';
  END IF;

  UPDATE ops.arrangement_runs
     SET cells       = COALESCE(_cells,'[]'::jsonb),
         assignments = COALESCE(_assignments,'[]'::jsonb),
         output_hash = _output_hash,
         diagnostics = COALESCE(_diagnostics,'{}'::jsonb),
         status      = 'succeeded'
   WHERE id = _run_id;

  IF _draft_rows IS NOT NULL AND jsonb_array_length(_draft_rows) > 0 THEN
    FOR _row IN SELECT * FROM jsonb_array_elements(_draft_rows) LOOP
      INSERT INTO ops.arrangements(
        tenant_id, orgunit_id, session_id, arrangement_date,
        title, status, notes, run_id, uploaded_by
      ) VALUES (
        _run.tenant_id, _run.orgunit_id, _run.session_id, _run.arrangement_date,
        COALESCE(_row->>'title', 'Draft arrangement'),
        'draft'::arrangement_status,
        _row->>'notes',
        _run.id,
        _run.generated_by
      );
      _inserted := _inserted + 1;
    END LOOP;
  END IF;

  RETURN _inserted;
END;
$$;

REVOKE ALL ON FUNCTION ops.begin_arrangement_run(uuid,uuid,date,text,int,text,jsonb,text,text,uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION ops.record_arrangement_draft(uuid,jsonb,jsonb,text,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.begin_arrangement_run(uuid,uuid,date,text,int,text,jsonb,text,text,uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION ops.record_arrangement_draft(uuid,jsonb,jsonb,text,jsonb,jsonb) TO service_role;

-- 5. Read view
CREATE OR REPLACE VIEW api_read.v_arrangement_run
  WITH (security_invoker = true) AS
SELECT id                 AS run_id,
       tenant_id,
       orgunit_id,
       session_id,
       arrangement_date,
       day_label,
       period_count,
       engine_version,
       seed,
       input_hash,
       output_hash,
       status,
       diagnostics,
       correlation_id,
       generated_by,
       created_at
FROM ops.arrangement_runs;

GRANT SELECT ON api_read.v_arrangement_run TO authenticated;
