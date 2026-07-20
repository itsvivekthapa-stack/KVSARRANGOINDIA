
-- M4 delta — additive only. No changes to existing columns or triggers.

ALTER TABLE ingestion.batches
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS artifact_kind text,
  ADD COLUMN IF NOT EXISTS gateway text,
  ADD COLUMN IF NOT EXISTS adapter_version text,
  ADD COLUMN IF NOT EXISTS raw_response_ref text,
  ADD COLUMN IF NOT EXISTS latency_ms integer,
  ADD COLUMN IF NOT EXISTS outcome text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='batches_artifact_kind_check') THEN
    ALTER TABLE ingestion.batches
      ADD CONSTRAINT batches_artifact_kind_check
      CHECK (artifact_kind IS NULL OR artifact_kind = ANY(ARRAY['timetable','roster','leave_notice','cca_roster']));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='batches_outcome_check') THEN
    ALTER TABLE ingestion.batches
      ADD CONSTRAINT batches_outcome_check
      CHECK (outcome IS NULL OR outcome = ANY(ARRAY['pending','success','empty','timeout','unavailable','rate_limited','malformed','cancelled','duplicate']));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_ingestion_batches_tenant_idem
  ON ingestion.batches(tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Seed M4 capability keys for administrators.
INSERT INTO platform.role_capabilities(role_key, capability_key) VALUES
  ('tenant_admin',      'ingestion.artifact.upload'),
  ('tenant_admin',      'ingestion.artifact.submit'),
  ('tenant_admin',      'ingestion.candidate.read'),
  ('platform_operator', 'ingestion.artifact.upload'),
  ('platform_operator', 'ingestion.artifact.submit'),
  ('platform_operator', 'ingestion.candidate.read')
ON CONFLICT DO NOTHING;

-- begin_batch — idempotent job intake. Returns (batch_id, duplicate).
CREATE OR REPLACE FUNCTION ingestion.begin_batch(
  _tenant_id uuid, _orgunit_id uuid, _session_id uuid,
  _source_uri text, _source_kind text, _artifact_kind text,
  _provider text, _provider_model text, _gateway text, _adapter_version text,
  _candidate_schema_version text,
  _idempotency_key text, _correlation_id uuid, _submitted_by uuid
) RETURNS TABLE(batch_id uuid, duplicate boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ingestion, pg_catalog
AS $$
DECLARE v_existing uuid; v_new uuid;
BEGIN
  IF _idempotency_key IS NOT NULL THEN
    SELECT id INTO v_existing FROM ingestion.batches
      WHERE tenant_id = _tenant_id AND idempotency_key = _idempotency_key;
    IF v_existing IS NOT NULL THEN
      batch_id := v_existing; duplicate := true; RETURN NEXT; RETURN;
    END IF;
  END IF;

  INSERT INTO ingestion.batches(
    tenant_id, orgunit_id, session_id, source_uri, source_kind, artifact_kind,
    provider, provider_model, gateway, adapter_version,
    candidate_schema_version, state, submitted_by, submitted_at,
    correlation_id, idempotency_key, outcome
  ) VALUES (
    _tenant_id, _orgunit_id, _session_id, _source_uri, _source_kind, _artifact_kind,
    _provider, _provider_model, _gateway, _adapter_version,
    _candidate_schema_version, 'pending', _submitted_by, now(),
    _correlation_id, _idempotency_key, 'pending'
  ) RETURNING id INTO v_new;

  batch_id := v_new; duplicate := false; RETURN NEXT;
END $$;

GRANT EXECUTE ON FUNCTION ingestion.begin_batch(uuid,uuid,uuid,text,text,text,text,text,text,text,text,text,uuid,uuid)
  TO authenticated, service_role;

-- record_candidate — insert a candidate into a pending batch.
CREATE OR REPLACE FUNCTION ingestion.record_candidate(
  _batch_id uuid, _candidate_type text, _external_key text,
  _payload jsonb, _provenance jsonb, _confidence numeric
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ingestion, pg_catalog
AS $$
DECLARE v_tenant uuid; v_org uuid; v_session uuid; v_ver text; v_state text; v_id uuid;
BEGIN
  SELECT tenant_id, orgunit_id, session_id, candidate_schema_version, state
    INTO v_tenant, v_org, v_session, v_ver, v_state
    FROM ingestion.batches WHERE id = _batch_id;
  IF v_tenant IS NULL THEN RAISE EXCEPTION 'Batch % not found', _batch_id USING ERRCODE='P0002'; END IF;
  IF v_state <> 'pending' THEN
    RAISE EXCEPTION 'Batch % not in pending state (state=%)', _batch_id, v_state USING ERRCODE='22023';
  END IF;

  INSERT INTO ingestion.candidates(
    batch_id, tenant_id, orgunit_id, session_id,
    candidate_schema_version, candidate_type, external_key,
    payload, provenance, confidence, state
  ) VALUES (
    _batch_id, v_tenant, v_org, v_session,
    v_ver, _candidate_type, _external_key,
    _payload, _provenance, _confidence, 'new'
  ) RETURNING id INTO v_id;

  RETURN v_id;
END $$;

GRANT EXECUTE ON FUNCTION ingestion.record_candidate(uuid,text,text,jsonb,jsonb,numeric)
  TO authenticated, service_role;

-- mark_batch_outcome — records adapter outcome without leaving pending state.
CREATE OR REPLACE FUNCTION ingestion.mark_batch_outcome(
  _batch_id uuid, _outcome text, _raw_response_ref text, _latency_ms integer
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ingestion, pg_catalog
AS $$
BEGIN
  UPDATE ingestion.batches
    SET outcome = _outcome,
        raw_response_ref = COALESCE(_raw_response_ref, raw_response_ref),
        latency_ms = COALESCE(_latency_ms, latency_ms),
        updated_at = now()
    WHERE id = _batch_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch % not found', _batch_id USING ERRCODE='P0002'; END IF;
END $$;

GRANT EXECUTE ON FUNCTION ingestion.mark_batch_outcome(uuid,text,text,integer)
  TO authenticated, service_role;

-- cancel_batch — pending → rejected, outcome='cancelled'.
CREATE OR REPLACE FUNCTION ingestion.cancel_batch(
  _batch_id uuid, _tenant_id uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ingestion, pg_catalog
AS $$
BEGIN
  UPDATE ingestion.batches
    SET state = 'rejected', outcome = 'cancelled', updated_at = now()
    WHERE id = _batch_id AND tenant_id = _tenant_id AND state = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Batch % not cancellable', _batch_id USING ERRCODE='22023';
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION ingestion.cancel_batch(uuid,uuid)
  TO authenticated, service_role;
