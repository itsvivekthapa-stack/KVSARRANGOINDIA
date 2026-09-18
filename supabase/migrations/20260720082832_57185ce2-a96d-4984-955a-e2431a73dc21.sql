
-- =====================================================================
-- M5 — Ingestion Review & Confirmation (additive only)
-- Governing ADRs: ADR-007, ADR-012, ADR-013, ADR-014
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Promotions ledger — records the canonical outcome of an accepted
--    candidate. Immutable; one row per candidate; the sole idempotency
--    key for ingestion.promote_candidate.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ingestion.promotions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id   uuid NOT NULL UNIQUE
                   REFERENCES ingestion.candidates(id) ON DELETE RESTRICT,
  tenant_id      uuid NOT NULL REFERENCES tenancy.tenants(id)  ON DELETE RESTRICT,
  orgunit_id     uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id     uuid NOT NULL,
  candidate_type text NOT NULL,
  canonical_schema text NOT NULL,
  canonical_table  text NOT NULL,
  canonical_id     uuid NOT NULL,
  promoted_by      uuid REFERENCES identity.persons(id) ON DELETE RESTRICT,
  correlation_id   uuid,
  created_at       timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON ingestion.promotions TO authenticated;
GRANT ALL    ON ingestion.promotions TO service_role;

CREATE INDEX IF NOT EXISTS ix_promotions_tenant_scope
  ON ingestion.promotions (tenant_id, orgunit_id, session_id);
CREATE INDEX IF NOT EXISTS ix_promotions_canonical
  ON ingestion.promotions (canonical_schema, canonical_table, canonical_id);

ALTER TABLE ingestion.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion.promotions FORCE  ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_promotions_no_update ON ingestion.promotions;
CREATE TRIGGER trg_promotions_no_update BEFORE UPDATE ON ingestion.promotions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();
DROP TRIGGER IF EXISTS trg_promotions_no_delete ON ingestion.promotions;
CREATE TRIGGER trg_promotions_no_delete BEFORE DELETE ON ingestion.promotions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_delete();

-- Tenant-scoped read policy — mirrors the ingestion.candidates model.
DROP POLICY IF EXISTS promotions_tenant_read ON ingestion.promotions;
CREATE POLICY promotions_tenant_read
  ON ingestion.promotions FOR SELECT TO authenticated
  USING (tenant_id IN (
    SELECT (row.tenant_id) FROM platform.resolve_request_context(auth.uid()) AS row
  ));

-- ---------------------------------------------------------------------
-- 2. Idempotency index on validation findings.
-- ---------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS ux_validation_findings_dedupe
  ON ingestion.validation_findings
     (candidate_id, rule_key, severity, md5(detail::text));

-- ---------------------------------------------------------------------
-- 3. Capability seeds for M5.
-- ---------------------------------------------------------------------
INSERT INTO platform.role_capabilities(role_key, capability_key) VALUES
  ('tenant_admin',      'ingestion.batch.validate'),
  ('tenant_admin',      'ingestion.candidate.review'),
  ('tenant_admin',      'ingestion.candidate.promote'),
  ('platform_operator', 'ingestion.batch.validate'),
  ('platform_operator', 'ingestion.candidate.review'),
  ('platform_operator', 'ingestion.candidate.promote'),
  ('reviewer',          'ingestion.batch.validate'),
  ('reviewer',          'ingestion.candidate.review'),
  ('reviewer',          'ingestion.candidate.read')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- 4. ingestion.record_findings_batch — deterministic gate.
--    _findings: jsonb array of {candidate_id, severity, rule_key, detail?}
--    Idempotent: duplicate findings collapse via ux_validation_findings_dedupe.
--    Transitions each touched candidate: any error -> 'invalid', else 'validated'.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION ingestion.record_findings_batch(
  _batch_id  uuid,
  _findings  jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ingestion, pg_catalog
AS $$
DECLARE
  v_batch    RECORD;
  v_inserted int := 0;
  v_skipped  int := 0;
  v_validated int := 0;
  v_invalid  int := 0;
  v_cand_ids uuid[];
BEGIN
  SELECT id, tenant_id, orgunit_id, session_id
    INTO v_batch
    FROM ingestion.batches
    WHERE id = _batch_id;
  IF v_batch.id IS NULL THEN
    RAISE EXCEPTION 'Batch % not found', _batch_id USING ERRCODE = 'P0002';
  END IF;

  -- Insert findings; ON CONFLICT DO NOTHING preserves idempotency.
  WITH input AS (
    SELECT
      (elem->>'candidate_id')::uuid AS candidate_id,
      (elem->>'severity')           AS severity,
      (elem->>'rule_key')           AS rule_key,
      COALESCE(elem->'detail', '{}'::jsonb) AS detail
    FROM jsonb_array_elements(COALESCE(_findings, '[]'::jsonb)) AS elem
  ),
  ins AS (
    INSERT INTO ingestion.validation_findings(
      candidate_id, batch_id, tenant_id, orgunit_id, session_id,
      severity, rule_key, detail
    )
    SELECT
      i.candidate_id, v_batch.id, v_batch.tenant_id, v_batch.orgunit_id, v_batch.session_id,
      i.severity, i.rule_key, i.detail
    FROM input i
    JOIN ingestion.candidates c ON c.id = i.candidate_id AND c.batch_id = v_batch.id
    ON CONFLICT ON CONSTRAINT ux_validation_findings_dedupe DO NOTHING
    RETURNING candidate_id
  )
  SELECT COUNT(*) INTO v_inserted FROM ins;

  -- Determine touched candidate set: any candidate in the batch that was in
  -- 'new' state, whether or not it produced findings — a clean candidate must
  -- still transition to 'validated'.
  SELECT COALESCE(array_agg(DISTINCT id), '{}'::uuid[]) INTO v_cand_ids
  FROM ingestion.candidates
  WHERE batch_id = v_batch.id AND state = 'new';

  -- Transition candidates atomically.
  WITH per_cand AS (
    SELECT c.id,
           EXISTS (
             SELECT 1 FROM ingestion.validation_findings f
             WHERE f.candidate_id = c.id AND f.severity = 'error'
           ) AS has_error
    FROM ingestion.candidates c
    WHERE c.id = ANY(v_cand_ids)
  ),
  upd AS (
    UPDATE ingestion.candidates c
       SET state = CASE WHEN pc.has_error THEN 'invalid' ELSE 'validated' END
      FROM per_cand pc
     WHERE c.id = pc.id
    RETURNING c.state
  )
  SELECT
    COUNT(*) FILTER (WHERE state='validated'),
    COUNT(*) FILTER (WHERE state='invalid')
    INTO v_validated, v_invalid
    FROM upd;

  RETURN jsonb_build_object(
    'batch_id',           v_batch.id,
    'findings_inserted',  v_inserted,
    'candidates_touched', COALESCE(array_length(v_cand_ids,1), 0),
    'validated',          v_validated,
    'invalid',            v_invalid
  );
END $$;

GRANT EXECUTE ON FUNCTION ingestion.record_findings_batch(uuid, jsonb)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------
-- 5. Per-type promoters (private). Each:
--    - takes a candidate row,
--    - inserts (or looks up) canonical row,
--    - returns (canonical_schema, canonical_table, canonical_id).
--    All are additive INSERT-with-conflict-return semantics. No updates
--    to canonical rows here (M5 scope: apply new facts only).
-- ---------------------------------------------------------------------

-- teacher -> identity.persons
CREATE OR REPLACE FUNCTION ingestion._promote_teacher(_cand ingestion.candidates)
RETURNS TABLE(canonical_schema text, canonical_table text, canonical_id uuid)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ingestion, identity, pg_catalog
AS $$
DECLARE
  v_display text := NULLIF(btrim(_cand.payload->>'display_name'), '');
  v_given   text := NULLIF(btrim(_cand.payload->>'given_name'),   '');
  v_family  text := NULLIF(btrim(_cand.payload->>'family_name'),  '');
  v_email   text := NULLIF(btrim(_cand.payload->>'email'),        '');
  v_phone   text := NULLIF(btrim(_cand.payload->>'phone'),        '');
  v_id      uuid;
BEGIN
  IF v_display IS NULL THEN
    RAISE EXCEPTION 'teacher.payload.display_name required' USING ERRCODE='22023';
  END IF;

  -- Prefer email uniqueness within tenant.
  IF v_email IS NOT NULL THEN
    SELECT id INTO v_id FROM identity.persons
     WHERE tenant_id = _cand.tenant_id AND lower(email) = lower(v_email)
     LIMIT 1;
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO identity.persons(
      tenant_id, orgunit_id, display_name, given_name, family_name, email, phone, status
    ) VALUES (
      _cand.tenant_id, _cand.orgunit_id, v_display, v_given, v_family, v_email, v_phone, 'active'
    ) RETURNING id INTO v_id;
  END IF;

  canonical_schema := 'identity';
  canonical_table  := 'persons';
  canonical_id     := v_id;
  RETURN NEXT;
END $$;

-- subject -> academic.subjects
CREATE OR REPLACE FUNCTION ingestion._promote_subject(_cand ingestion.candidates)
RETURNS TABLE(canonical_schema text, canonical_table text, canonical_id uuid)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ingestion, academic, pg_catalog
AS $$
DECLARE
  v_code text := NULLIF(btrim(_cand.payload->>'code'), '');
  v_name text := NULLIF(btrim(_cand.payload->>'display_name'), '');
  v_id   uuid;
BEGIN
  IF v_code IS NULL OR v_name IS NULL THEN
    RAISE EXCEPTION 'subject.payload requires code and display_name' USING ERRCODE='22023';
  END IF;

  SELECT id INTO v_id FROM academic.subjects
    WHERE tenant_id = _cand.tenant_id
      AND orgunit_id = _cand.orgunit_id
      AND code = v_code
    LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO academic.subjects(tenant_id, orgunit_id, code, display_name, status)
    VALUES (_cand.tenant_id, _cand.orgunit_id, v_code, v_name, 'active')
    RETURNING id INTO v_id;
  END IF;

  canonical_schema := 'academic';
  canonical_table  := 'subjects';
  canonical_id     := v_id;
  RETURN NEXT;
END $$;

-- room -> academic.rooms
CREATE OR REPLACE FUNCTION ingestion._promote_room(_cand ingestion.candidates)
RETURNS TABLE(canonical_schema text, canonical_table text, canonical_id uuid)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ingestion, academic, pg_catalog
AS $$
DECLARE
  v_code text := NULLIF(btrim(_cand.payload->>'code'), '');
  v_name text := NULLIF(btrim(_cand.payload->>'display_name'), '');
  v_id   uuid;
BEGIN
  IF v_code IS NULL OR v_name IS NULL THEN
    RAISE EXCEPTION 'room.payload requires code and display_name' USING ERRCODE='22023';
  END IF;
  SELECT id INTO v_id FROM academic.rooms
    WHERE tenant_id = _cand.tenant_id
      AND orgunit_id = _cand.orgunit_id
      AND code = v_code
    LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO academic.rooms(tenant_id, orgunit_id, code, display_name, status)
    VALUES (_cand.tenant_id, _cand.orgunit_id, v_code, v_name, 'active')
    RETURNING id INTO v_id;
  END IF;
  canonical_schema := 'academic';
  canonical_table  := 'rooms';
  canonical_id     := v_id;
  RETURN NEXT;
END $$;

-- section -> academic.sections
CREATE OR REPLACE FUNCTION ingestion._promote_section(_cand ingestion.candidates)
RETURNS TABLE(canonical_schema text, canonical_table text, canonical_id uuid)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ingestion, academic, pg_catalog
AS $$
DECLARE
  v_code text := NULLIF(btrim(_cand.payload->>'code'), '');
  v_name text := NULLIF(btrim(_cand.payload->>'display_name'), '');
  v_id   uuid;
BEGIN
  IF v_code IS NULL OR v_name IS NULL THEN
    RAISE EXCEPTION 'section.payload requires code and display_name' USING ERRCODE='22023';
  END IF;
  SELECT id INTO v_id FROM academic.sections
    WHERE tenant_id = _cand.tenant_id
      AND orgunit_id = _cand.orgunit_id
      AND code = v_code
    LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO academic.sections(tenant_id, orgunit_id, code, display_name, status)
    VALUES (_cand.tenant_id, _cand.orgunit_id, v_code, v_name, 'active')
    RETURNING id INTO v_id;
  END IF;
  canonical_schema := 'academic';
  canonical_table  := 'sections';
  canonical_id     := v_id;
  RETURN NEXT;
END $$;

-- person_role -> identity.person_roles
-- Requires payload.person_id (canonical), payload.role_key, payload.valid_from.
CREATE OR REPLACE FUNCTION ingestion._promote_person_role(_cand ingestion.candidates)
RETURNS TABLE(canonical_schema text, canonical_table text, canonical_id uuid)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ingestion, identity, pg_catalog
AS $$
DECLARE
  v_person   uuid := NULLIF(_cand.payload->>'person_id', '')::uuid;
  v_role     text := NULLIF(btrim(_cand.payload->>'role_key'), '');
  v_from     date := NULLIF(_cand.payload->>'valid_from', '')::date;
  v_to       date := NULLIF(_cand.payload->>'valid_to', '')::date;
  v_id       uuid;
BEGIN
  IF v_person IS NULL OR v_role IS NULL OR v_from IS NULL THEN
    RAISE EXCEPTION 'person_role.payload requires person_id, role_key, valid_from'
      USING ERRCODE='22023';
  END IF;

  -- If an active open-ended assignment already exists, treat as idempotent.
  SELECT id INTO v_id
    FROM identity.person_roles
   WHERE tenant_id  = _cand.tenant_id
     AND orgunit_id = _cand.orgunit_id
     AND person_id  = v_person
     AND role_key   = v_role
     AND status     = 'active'
     AND valid_to IS NULL
     AND COALESCE(session_id, '00000000-0000-0000-0000-000000000000'::uuid)
         = COALESCE(_cand.session_id, '00000000-0000-0000-0000-000000000000'::uuid)
   LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO identity.person_roles(
      tenant_id, orgunit_id, person_id, role_key, session_id,
      valid_from, valid_to, status, granted_by
    ) VALUES (
      _cand.tenant_id, _cand.orgunit_id, v_person, v_role, _cand.session_id,
      v_from, v_to, 'active', NULL
    ) RETURNING id INTO v_id;
  END IF;

  canonical_schema := 'identity';
  canonical_table  := 'person_roles';
  canonical_id     := v_id;
  RETURN NEXT;
END $$;

-- ---------------------------------------------------------------------
-- 6. ingestion.promote_candidate — dispatcher + idempotency + session gate.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION ingestion.promote_candidate(
  _candidate_id uuid,
  _actor        uuid
) RETURNS TABLE(
  canonical_schema text,
  canonical_table  text,
  canonical_id     uuid,
  idempotent_hit   boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ingestion, academic, identity, pg_catalog
AS $$
DECLARE
  v_cand      ingestion.candidates;
  v_existing  ingestion.promotions;
  v_review    RECORD;
  v_sess_state academic.session_state;
  v_result    RECORD;
BEGIN
  -- Lock the candidate row.
  SELECT * INTO v_cand
    FROM ingestion.candidates
    WHERE id = _candidate_id
    FOR UPDATE;
  IF v_cand.id IS NULL THEN
    RAISE EXCEPTION 'candidate % not found', _candidate_id USING ERRCODE='P0002';
  END IF;

  -- Idempotent hit?
  SELECT * INTO v_existing FROM ingestion.promotions WHERE candidate_id = _candidate_id;
  IF v_existing.id IS NOT NULL THEN
    canonical_schema := v_existing.canonical_schema;
    canonical_table  := v_existing.canonical_table;
    canonical_id     := v_existing.canonical_id;
    idempotent_hit   := true;
    RETURN NEXT;
    RETURN;
  END IF;

  -- Review must exist and be an accept-class action.
  SELECT action INTO v_review FROM ingestion.review_actions
    WHERE candidate_id = _candidate_id;
  IF v_review IS NULL THEN
    RAISE EXCEPTION 'candidate % has no review action', _candidate_id USING ERRCODE='22023';
  END IF;
  IF v_review.action NOT IN ('accepted','corrected') THEN
    RAISE EXCEPTION 'candidate % is not accepted (review=%)', _candidate_id, v_review.action
      USING ERRCODE='22023';
  END IF;

  -- Session must be mutable.
  SELECT state INTO v_sess_state FROM academic.sessions WHERE id = v_cand.session_id;
  IF v_sess_state IS NULL THEN
    RAISE EXCEPTION 'session % not found', v_cand.session_id USING ERRCODE='P0002';
  END IF;
  IF v_sess_state NOT IN ('active','closing') THEN
    RAISE EXCEPTION 'session state % is not mutable', v_sess_state USING ERRCODE='22023';
  END IF;

  -- Dispatch by candidate_type.
  IF v_cand.candidate_type = 'teacher' THEN
    SELECT * INTO v_result FROM ingestion._promote_teacher(v_cand);
  ELSIF v_cand.candidate_type = 'subject' THEN
    SELECT * INTO v_result FROM ingestion._promote_subject(v_cand);
  ELSIF v_cand.candidate_type = 'room' THEN
    SELECT * INTO v_result FROM ingestion._promote_room(v_cand);
  ELSIF v_cand.candidate_type = 'section' THEN
    SELECT * INTO v_result FROM ingestion._promote_section(v_cand);
  ELSIF v_cand.candidate_type = 'person_role' THEN
    SELECT * INTO v_result FROM ingestion._promote_person_role(v_cand);
  ELSE
    -- timetable_slot and 'other' are unsupported in M5 (see M5 delivery report).
    RAISE EXCEPTION 'promotion unsupported for candidate_type=%', v_cand.candidate_type
      USING ERRCODE='0A000';
  END IF;

  -- Record the promotion (idempotent guarantor).
  INSERT INTO ingestion.promotions(
    candidate_id, tenant_id, orgunit_id, session_id,
    candidate_type, canonical_schema, canonical_table, canonical_id,
    promoted_by, correlation_id
  ) VALUES (
    v_cand.id, v_cand.tenant_id, v_cand.orgunit_id, v_cand.session_id,
    v_cand.candidate_type, v_result.canonical_schema, v_result.canonical_table, v_result.canonical_id,
    _actor, NULL
  );

  -- Move candidate to 'superseded' — state change only; frozen trigger allows.
  UPDATE ingestion.candidates SET state = 'superseded' WHERE id = v_cand.id;

  canonical_schema := v_result.canonical_schema;
  canonical_table  := v_result.canonical_table;
  canonical_id     := v_result.canonical_id;
  idempotent_hit   := false;
  RETURN NEXT;
END $$;

GRANT EXECUTE ON FUNCTION ingestion.promote_candidate(uuid, uuid)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------
-- 7. Read views (security_invoker so RLS on base tables applies).
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_ingestion_findings
WITH (security_invoker = true) AS
SELECT
  f.id            AS finding_id,
  f.candidate_id,
  f.batch_id,
  f.tenant_id,
  f.orgunit_id,
  f.session_id,
  f.severity,
  f.rule_key,
  f.detail,
  f.created_at
FROM ingestion.validation_findings f;

COMMENT ON VIEW api_read.v_ingestion_findings IS
  'Deterministic validation findings per candidate (RLS-scoped).';

CREATE OR REPLACE VIEW api_read.v_ingestion_batch_summary
WITH (security_invoker = true) AS
SELECT
  b.id AS batch_id,
  b.tenant_id,
  b.orgunit_id,
  b.session_id,
  b.state       AS batch_state,
  b.outcome     AS adapter_outcome,
  COUNT(c.*)                                     AS candidates_total,
  COUNT(c.*) FILTER (WHERE c.state='new')        AS candidates_new,
  COUNT(c.*) FILTER (WHERE c.state='validated')  AS candidates_validated,
  COUNT(c.*) FILTER (WHERE c.state='invalid')    AS candidates_invalid,
  COUNT(c.*) FILTER (WHERE c.state='accepted')   AS candidates_accepted,
  COUNT(c.*) FILTER (WHERE c.state='rejected')   AS candidates_rejected,
  COUNT(c.*) FILTER (WHERE c.state='superseded') AS candidates_promoted,
  COALESCE(SUM(CASE WHEN f.severity='error'   THEN 1 ELSE 0 END), 0) AS findings_errors,
  COALESCE(SUM(CASE WHEN f.severity='warning' THEN 1 ELSE 0 END), 0) AS findings_warnings,
  COALESCE(SUM(CASE WHEN f.severity='info'    THEN 1 ELSE 0 END), 0) AS findings_info
FROM ingestion.batches b
LEFT JOIN ingestion.candidates c ON c.batch_id = b.id
LEFT JOIN ingestion.validation_findings f ON f.batch_id = b.id
GROUP BY b.id, b.tenant_id, b.orgunit_id, b.session_id, b.state, b.outcome;

COMMENT ON VIEW api_read.v_ingestion_batch_summary IS
  'Per-batch state counts + finding aggregates (RLS-scoped).';

GRANT SELECT ON api_read.v_ingestion_findings       TO authenticated;
GRANT SELECT ON api_read.v_ingestion_batch_summary  TO authenticated;

-- ---------------------------------------------------------------------
-- 8. RLS on ingestion.promotions — tenant-scoped read + service-role writes.
--    Writes flow only through the SECURITY DEFINER promote_candidate function.
-- ---------------------------------------------------------------------
-- (single SELECT policy above; INSERT/UPDATE/DELETE fall through as denied.)
