
CREATE TABLE IF NOT EXISTS ingestion.supported_schema_versions (
  version text PRIMARY KEY CHECK (version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  status text NOT NULL CHECK (status IN ('supported','deprecated','retired')),
  introduced_at timestamptz NOT NULL DEFAULT now(),
  retired_at timestamptz,
  notes text,
  CONSTRAINT ck_retired_consistency CHECK ((status='retired') = (retired_at IS NOT NULL))
);
ALTER TABLE ingestion.supported_schema_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion.supported_schema_versions FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "catalog_read_supported_versions" ON ingestion.supported_schema_versions;
CREATE POLICY "catalog_read_supported_versions"
  ON ingestion.supported_schema_versions FOR SELECT TO authenticated USING (true);
INSERT INTO ingestion.supported_schema_versions (version, status, notes)
VALUES ('1.0.0','supported','Initial IngestionCandidate schema (M6 bootstrap).')
ON CONFLICT (version) DO NOTHING;

CREATE TABLE IF NOT EXISTS ingestion.review_reason_codes (
  code text PRIMARY KEY CHECK (length(btrim(code)) BETWEEN 1 AND 64),
  label text NOT NULL,
  applies_to text NOT NULL CHECK (applies_to IN ('accepted','rejected','corrected','any')),
  active boolean NOT NULL DEFAULT true
);
ALTER TABLE ingestion.review_reason_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion.review_reason_codes FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "catalog_read_reason_codes" ON ingestion.review_reason_codes;
CREATE POLICY "catalog_read_reason_codes"
  ON ingestion.review_reason_codes FOR SELECT TO authenticated USING (true);
INSERT INTO ingestion.review_reason_codes (code, label, applies_to) VALUES
  ('correct','Data is correct as parsed','accepted'),
  ('reviewer_corrected','Reviewer corrected minor errors','corrected'),
  ('source_unreadable','Source cell unreadable','rejected'),
  ('out_of_scope','Not in scope for this session','rejected'),
  ('duplicate','Duplicate of existing entity','rejected')
ON CONFLICT (code) DO NOTHING;

CREATE OR REPLACE FUNCTION ingestion.tg_verify_session_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ingestion, academic, pg_catalog
AS $fn$
DECLARE v_tenant uuid; v_org uuid; v_state academic.session_state;
BEGIN
  SELECT tenant_id, orgunit_id, state INTO v_tenant, v_org, v_state
    FROM academic.sessions WHERE id = NEW.session_id;
  IF v_tenant IS NULL THEN RAISE EXCEPTION 'Session % does not exist', NEW.session_id; END IF;
  IF v_tenant <> NEW.tenant_id OR v_org <> NEW.orgunit_id THEN
    RAISE EXCEPTION 'Session % does not belong to tenant/orgunit (%,%)',
      NEW.session_id, NEW.tenant_id, NEW.orgunit_id;
  END IF;
  IF v_state = 'archived' THEN
    RAISE EXCEPTION 'Ingestion write forbidden: session % is archived.', NEW.session_id;
  END IF;
  RETURN NEW;
END; $fn$;

CREATE TABLE IF NOT EXISTS ingestion.batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL,
  source_uri text NOT NULL CHECK (length(btrim(source_uri))>0),
  source_kind text NOT NULL CHECK (source_kind IN ('xlsx','csv','pdf','image','other')),
  provider text NOT NULL CHECK (length(btrim(provider))>0),
  provider_model text NOT NULL CHECK (length(btrim(provider_model))>0),
  candidate_schema_version text NOT NULL
    REFERENCES ingestion.supported_schema_versions(version) ON DELETE RESTRICT,
  state text NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending','validating','ready_for_review','accepted','rejected','expired')),
  submitted_by uuid REFERENCES identity.persons(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  validated_at timestamptz,
  finalized_at timestamptz,
  correlation_id uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_batches_scope
  ON ingestion.batches (tenant_id, orgunit_id, session_id, state, submitted_at DESC);
DROP TRIGGER IF EXISTS trg_batches_set_updated_at ON ingestion.batches;
CREATE TRIGGER trg_batches_set_updated_at BEFORE UPDATE ON ingestion.batches
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();
DROP TRIGGER IF EXISTS trg_batches_verify_session_ins ON ingestion.batches;
CREATE TRIGGER trg_batches_verify_session_ins BEFORE INSERT ON ingestion.batches
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_verify_session_scope();
DROP TRIGGER IF EXISTS trg_batches_verify_session_upd ON ingestion.batches;
CREATE TRIGGER trg_batches_verify_session_upd BEFORE UPDATE ON ingestion.batches
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_verify_session_scope();

CREATE OR REPLACE FUNCTION ingestion.tg_batch_state_machine()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ingestion, pg_catalog
AS $fn$
BEGIN
  IF NEW.tenant_id<>OLD.tenant_id OR NEW.orgunit_id<>OLD.orgunit_id
  OR NEW.session_id<>OLD.session_id OR NEW.candidate_schema_version<>OLD.candidate_schema_version THEN
    RAISE EXCEPTION 'Batch identity/version columns are immutable';
  END IF;
  IF NEW.state<>OLD.state THEN
    IF NOT (
      (OLD.state='pending'          AND NEW.state IN ('validating','rejected','expired'))
      OR (OLD.state='validating'    AND NEW.state IN ('ready_for_review','rejected','expired'))
      OR (OLD.state='ready_for_review' AND NEW.state IN ('accepted','rejected','expired'))
    ) THEN
      RAISE EXCEPTION 'Illegal ingestion batch transition: % -> %', OLD.state, NEW.state;
    END IF;
    IF NEW.state='validating' AND NEW.validated_at IS NULL THEN NEW.validated_at := now(); END IF;
    IF NEW.state IN ('accepted','rejected','expired') AND NEW.finalized_at IS NULL
      THEN NEW.finalized_at := now(); END IF;
  END IF;
  RETURN NEW;
END; $fn$;
DROP TRIGGER IF EXISTS trg_batches_state_machine ON ingestion.batches;
CREATE TRIGGER trg_batches_state_machine BEFORE UPDATE ON ingestion.batches
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_batch_state_machine();
ALTER TABLE ingestion.batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion.batches FORCE  ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ingestion.candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES ingestion.batches(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL,
  candidate_schema_version text NOT NULL
    REFERENCES ingestion.supported_schema_versions(version) ON DELETE RESTRICT,
  candidate_type text NOT NULL
    CHECK (candidate_type IN ('teacher','subject','room','section','timetable_slot','person_role','other')),
  external_key text,
  payload jsonb NOT NULL,
  provenance jsonb NOT NULL DEFAULT '{}'::jsonb,
  confidence numeric(4,3) CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  state text NOT NULL DEFAULT 'new'
    CHECK (state IN ('new','validated','invalid','accepted','rejected','superseded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_candidates_batch ON ingestion.candidates (batch_id, candidate_type);
CREATE INDEX IF NOT EXISTS ix_candidates_scope
  ON ingestion.candidates (tenant_id, orgunit_id, session_id, state);
CREATE INDEX IF NOT EXISTS gin_candidates_payload    ON ingestion.candidates USING GIN (payload);
CREATE INDEX IF NOT EXISTS gin_candidates_provenance ON ingestion.candidates USING GIN (provenance);
DROP TRIGGER IF EXISTS trg_candidates_set_updated_at ON ingestion.candidates;
CREATE TRIGGER trg_candidates_set_updated_at BEFORE UPDATE ON ingestion.candidates
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();
DROP TRIGGER IF EXISTS trg_candidates_verify_session_ins ON ingestion.candidates;
CREATE TRIGGER trg_candidates_verify_session_ins BEFORE INSERT ON ingestion.candidates
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_verify_session_scope();
DROP TRIGGER IF EXISTS trg_candidates_verify_session_upd ON ingestion.candidates;
CREATE TRIGGER trg_candidates_verify_session_upd BEFORE UPDATE ON ingestion.candidates
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_verify_session_scope();

CREATE OR REPLACE FUNCTION ingestion.tg_candidate_version_gate()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ingestion, pg_catalog
AS $fn$
DECLARE v_batch_ver text; v_status text;
BEGIN
  SELECT candidate_schema_version INTO v_batch_ver FROM ingestion.batches WHERE id = NEW.batch_id;
  IF v_batch_ver IS NULL THEN RAISE EXCEPTION 'Ingestion batch % not found', NEW.batch_id; END IF;
  IF NEW.candidate_schema_version <> v_batch_ver THEN
    RAISE EXCEPTION 'Candidate schema version % must match batch version %',
      NEW.candidate_schema_version, v_batch_ver;
  END IF;
  SELECT status INTO v_status FROM ingestion.supported_schema_versions
    WHERE version = NEW.candidate_schema_version;
  IF v_status IS DISTINCT FROM 'supported' THEN
    RAISE EXCEPTION 'Ingestion candidate schema version % is not supported (status=%).',
      NEW.candidate_schema_version, COALESCE(v_status,'unknown');
  END IF;
  RETURN NEW;
END; $fn$;
DROP TRIGGER IF EXISTS trg_candidate_bi_version_gate ON ingestion.candidates;
CREATE TRIGGER trg_candidate_bi_version_gate BEFORE INSERT ON ingestion.candidates
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_candidate_version_gate();

CREATE OR REPLACE FUNCTION ingestion.tg_candidate_parent_consistency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ingestion, pg_catalog
AS $fn$
DECLARE v_tenant uuid; v_org uuid; v_session uuid;
BEGIN
  SELECT tenant_id, orgunit_id, session_id INTO v_tenant, v_org, v_session
    FROM ingestion.batches WHERE id = NEW.batch_id;
  IF NEW.tenant_id<>v_tenant OR NEW.orgunit_id<>v_org OR NEW.session_id<>v_session THEN
    RAISE EXCEPTION 'Candidate tenant/orgunit/session must match parent batch %', NEW.batch_id;
  END IF;
  RETURN NEW;
END; $fn$;
DROP TRIGGER IF EXISTS trg_candidate_parent_ins ON ingestion.candidates;
CREATE TRIGGER trg_candidate_parent_ins BEFORE INSERT ON ingestion.candidates
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_candidate_parent_consistency();

CREATE OR REPLACE FUNCTION ingestion.tg_candidate_frozen_after_review()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ingestion, pg_catalog
AS $fn$
DECLARE v_has_review boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM ingestion.review_actions WHERE candidate_id = OLD.id)
    INTO v_has_review;
  IF v_has_review AND (
        NEW.payload IS DISTINCT FROM OLD.payload
     OR NEW.provenance IS DISTINCT FROM OLD.provenance
     OR NEW.candidate_type IS DISTINCT FROM OLD.candidate_type
     OR NEW.candidate_schema_version IS DISTINCT FROM OLD.candidate_schema_version) THEN
    RAISE EXCEPTION 'Candidate % is frozen: a review action exists (ADR-013).', OLD.id;
  END IF;
  IF NEW.tenant_id<>OLD.tenant_id OR NEW.orgunit_id<>OLD.orgunit_id
  OR NEW.session_id<>OLD.session_id OR NEW.batch_id<>OLD.batch_id THEN
    RAISE EXCEPTION 'Candidate identity columns are immutable';
  END IF;
  RETURN NEW;
END; $fn$;
DROP TRIGGER IF EXISTS trg_candidate_frozen_after_review ON ingestion.candidates;
CREATE TRIGGER trg_candidate_frozen_after_review BEFORE UPDATE ON ingestion.candidates
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_candidate_frozen_after_review();
ALTER TABLE ingestion.candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion.candidates FORCE  ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ingestion.validation_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES ingestion.candidates(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES ingestion.batches(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL,
  severity text NOT NULL CHECK (severity IN ('info','warning','error')),
  rule_key text NOT NULL CHECK (length(btrim(rule_key)) BETWEEN 1 AND 128),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_findings_candidate ON ingestion.validation_findings (candidate_id, severity);
CREATE INDEX IF NOT EXISTS ix_findings_batch     ON ingestion.validation_findings (batch_id, severity);
CREATE INDEX IF NOT EXISTS ix_findings_rule      ON ingestion.validation_findings (tenant_id, rule_key);
DROP TRIGGER IF EXISTS trg_findings_no_update ON ingestion.validation_findings;
CREATE TRIGGER trg_findings_no_update BEFORE UPDATE ON ingestion.validation_findings
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();
ALTER TABLE ingestion.validation_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion.validation_findings FORCE  ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ingestion.review_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES ingestion.candidates(id) ON DELETE RESTRICT,
  batch_id uuid NOT NULL REFERENCES ingestion.batches(id) ON DELETE RESTRICT,
  tenant_id uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('accepted','rejected','corrected')),
  reviewer_person_id uuid NOT NULL REFERENCES identity.persons(id) ON DELETE RESTRICT,
  correction_payload jsonb,
  reason_code text REFERENCES ingestion.review_reason_codes(code) ON DELETE RESTRICT,
  correlation_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_correction_only_when_corrected
    CHECK ((action='corrected') = (correction_payload IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_review_one_per_candidate
  ON ingestion.review_actions (candidate_id);
CREATE INDEX IF NOT EXISTS ix_review_batch    ON ingestion.review_actions (batch_id, action);
CREATE INDEX IF NOT EXISTS ix_review_reviewer ON ingestion.review_actions (reviewer_person_id, created_at DESC);
DROP TRIGGER IF EXISTS trg_review_no_update ON ingestion.review_actions;
CREATE TRIGGER trg_review_no_update BEFORE UPDATE ON ingestion.review_actions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();
DROP TRIGGER IF EXISTS trg_review_no_delete ON ingestion.review_actions;
CREATE TRIGGER trg_review_no_delete BEFORE DELETE ON ingestion.review_actions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_delete();

CREATE OR REPLACE FUNCTION ingestion.tg_review_precondition()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ingestion, pg_catalog
AS $fn$
DECLARE v_state text; v_tenant uuid; v_org uuid; v_session uuid; v_errors int;
BEGIN
  SELECT state, tenant_id, orgunit_id, session_id
    INTO v_state, v_tenant, v_org, v_session
    FROM ingestion.candidates WHERE id = NEW.candidate_id;
  IF v_state IS NULL THEN RAISE EXCEPTION 'Candidate % not found', NEW.candidate_id; END IF;
  IF NEW.tenant_id<>v_tenant OR NEW.orgunit_id<>v_org OR NEW.session_id<>v_session THEN
    RAISE EXCEPTION 'Review tenancy/session must match candidate %', NEW.candidate_id;
  END IF;
  IF v_state NOT IN ('validated','invalid') THEN
    RAISE EXCEPTION 'Candidate % is not in a reviewable state (state=%). Validation gate must run first (ADR-013).',
      NEW.candidate_id, v_state;
  END IF;
  IF NEW.action='accepted' THEN
    SELECT count(*) INTO v_errors FROM ingestion.validation_findings
      WHERE candidate_id=NEW.candidate_id AND severity='error';
    IF v_errors>0 THEN
      RAISE EXCEPTION 'Cannot accept candidate % with % unresolved error finding(s).',
        NEW.candidate_id, v_errors;
    END IF;
  END IF;
  RETURN NEW;
END; $fn$;
DROP TRIGGER IF EXISTS trg_review_precondition ON ingestion.review_actions;
CREATE TRIGGER trg_review_precondition BEFORE INSERT ON ingestion.review_actions
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_review_precondition();
DROP TRIGGER IF EXISTS trg_review_verify_session ON ingestion.review_actions;
CREATE TRIGGER trg_review_verify_session BEFORE INSERT ON ingestion.review_actions
  FOR EACH ROW EXECUTE FUNCTION ingestion.tg_verify_session_scope();
ALTER TABLE ingestion.review_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion.review_actions FORCE  ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA ingestion TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  ingestion.batches, ingestion.candidates,
  ingestion.validation_findings, ingestion.review_actions TO authenticated;
GRANT SELECT ON
  ingestion.supported_schema_versions, ingestion.review_reason_codes TO authenticated;
GRANT ALL ON
  ingestion.batches, ingestion.candidates,
  ingestion.validation_findings, ingestion.review_actions,
  ingestion.supported_schema_versions, ingestion.review_reason_codes TO service_role;

DO $isolation$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
  FROM pg_constraint c
  JOIN pg_class      t  ON t.oid  = c.conrelid
  JOIN pg_namespace  tn ON tn.oid = t.relnamespace
  JOIN pg_class      rt ON rt.oid = c.confrelid
  JOIN pg_namespace  rn ON rn.oid = rt.relnamespace
  WHERE c.contype='f' AND tn.nspname='ingestion' AND rn.nspname IN ('academic','ops');
  IF n<>0 THEN RAISE EXCEPTION 'ADR-013 isolation violated: % FK(s) from ingestion.* to academic/ops', n; END IF;
END $isolation$;

DO $verify$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_tables WHERE schemaname='ingestion'
    AND tablename IN ('batches','candidates','validation_findings','review_actions',
                      'supported_schema_versions','review_reason_codes');
  IF n<>6 THEN RAISE EXCEPTION 'M6: expected 6 ingestion tables, found %', n; END IF;
  PERFORM 1 FROM ingestion.supported_schema_versions WHERE version='1.0.0' AND status='supported';
  IF NOT FOUND THEN RAISE EXCEPTION 'M6: bootstrap version missing'; END IF;
  PERFORM 1 FROM pg_indexes WHERE schemaname='ingestion' AND indexname='ux_review_one_per_candidate';
  IF NOT FOUND THEN RAISE EXCEPTION 'M6: one-review-per-candidate invariant missing'; END IF;
  SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
    WHERE ns.nspname='ingestion' AND c.relkind='r'
      AND (c.relrowsecurity=false OR c.relforcerowsecurity=false);
  IF n<>0 THEN RAISE EXCEPTION 'M6: RLS not enabled+forced on % ingestion tables', n; END IF;
  RAISE NOTICE 'M6 Ingestion verification OK';
END $verify$;

INSERT INTO platform.schema_migration_log (name, checksum, sql_text, notes)
VALUES ('M6-ingestion',
        md5('M6-ingestion-v3'),
        'See migration source in supabase/migrations.',
        'Ingestion (ADR-013): batches, candidates, findings, review actions, governed schema-version and reason-code catalogs. No FK to academic/ops; session existence + archived-guard enforced via trigger. Version gate, review precondition, and post-review freeze enforced in DB. Domain-table policies deferred to M9.');
