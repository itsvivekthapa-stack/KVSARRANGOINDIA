
DO $$ BEGIN
  CREATE TYPE ops.arrangement_status AS ENUM ('draft','scheduled','published','superseded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE ops.draft_status AS ENUM ('open','published','discarded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION platform.tg_block_when_session_archived()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = platform, academic, pg_catalog
AS $fn$
DECLARE v_session_id uuid; v_state academic.session_state;
BEGIN
  v_session_id := COALESCE(NEW.session_id, OLD.session_id);
  IF v_session_id IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
  SELECT state INTO v_state FROM academic.sessions WHERE id = v_session_id;
  IF v_state = 'archived' THEN
    RAISE EXCEPTION 'Operation forbidden: academic session % is archived (immutable).', v_session_id
      USING ERRCODE='check_violation';
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $fn$;

CREATE TABLE IF NOT EXISTS ops.arrangement_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  timetable_id uuid NOT NULL REFERENCES academic.timetables(id) ON DELETE RESTRICT,
  arrangement_date date NOT NULL,
  day_label text NOT NULL,
  period_count integer NOT NULL CHECK (period_count>0 AND period_count<=20),
  input_hash text NOT NULL,
  engine_version text NOT NULL,
  cells jsonb NOT NULL DEFAULT '[]'::jsonb,
  assignments jsonb NOT NULL DEFAULT '[]'::jsonb,
  generated_by uuid REFERENCES identity.persons(id) ON DELETE SET NULL,
  correlation_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ux_arrangement_runs_deterministic
    UNIQUE (tenant_id, orgunit_id, session_id, arrangement_date, input_hash, engine_version)
);
CREATE INDEX IF NOT EXISTS ix_arrangement_runs_date
  ON ops.arrangement_runs (tenant_id, orgunit_id, session_id, arrangement_date DESC);
DROP TRIGGER IF EXISTS trg_arrangement_runs_no_update ON ops.arrangement_runs;
CREATE TRIGGER trg_arrangement_runs_no_update BEFORE UPDATE ON ops.arrangement_runs
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();
DROP TRIGGER IF EXISTS trg_arrangement_runs_no_delete ON ops.arrangement_runs;
CREATE TRIGGER trg_arrangement_runs_no_delete BEFORE DELETE ON ops.arrangement_runs
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_delete();
DROP TRIGGER IF EXISTS trg_arrangement_runs_session_guard ON ops.arrangement_runs;
CREATE TRIGGER trg_arrangement_runs_session_guard BEFORE INSERT ON ops.arrangement_runs
  FOR EACH ROW EXECUTE FUNCTION platform.tg_block_when_session_archived();
ALTER TABLE ops.arrangement_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.arrangement_runs FORCE  ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ops.arrangements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  arrangement_date date NOT NULL,
  title text NOT NULL CHECK (length(btrim(title))>0),
  status ops.arrangement_status NOT NULL DEFAULT 'draft',
  file_url text,
  file_type text,
  notes text,
  run_id uuid REFERENCES ops.arrangement_runs(id) ON DELETE RESTRICT,
  edit_count integer NOT NULL DEFAULT 0 CHECK (edit_count>=0),
  uploaded_by uuid REFERENCES identity.persons(id) ON DELETE SET NULL,
  last_edited_by uuid REFERENCES identity.persons(id) ON DELETE SET NULL,
  scheduled_publish_at timestamptz,
  published_at timestamptz,
  superseded_at timestamptz,
  superseded_by uuid REFERENCES ops.arrangements(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_arr_scheduled_needs_ts CHECK (status<>'scheduled' OR scheduled_publish_at IS NOT NULL),
  CONSTRAINT ck_arr_published_needs_ts CHECK (status<>'published' OR published_at IS NOT NULL),
  CONSTRAINT ck_arr_superseded_needs_ts CHECK (status<>'superseded' OR superseded_at IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_arrangements_one_published_per_day
  ON ops.arrangements (tenant_id, orgunit_id, session_id, arrangement_date) WHERE status='published';
CREATE INDEX IF NOT EXISTS ix_arrangements_lookup
  ON ops.arrangements (tenant_id, orgunit_id, session_id, arrangement_date DESC, status);
CREATE INDEX IF NOT EXISTS ix_arrangements_run
  ON ops.arrangements (run_id) WHERE run_id IS NOT NULL;
DROP TRIGGER IF EXISTS trg_arrangements_set_updated_at ON ops.arrangements;
CREATE TRIGGER trg_arrangements_set_updated_at BEFORE UPDATE ON ops.arrangements
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

CREATE OR REPLACE FUNCTION ops.tg_arrangements_lifecycle()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ops, pg_catalog
AS $fn$
BEGIN
  IF NEW.tenant_id<>OLD.tenant_id OR NEW.orgunit_id<>OLD.orgunit_id
  OR NEW.session_id<>OLD.session_id OR NEW.arrangement_date<>OLD.arrangement_date THEN
    RAISE EXCEPTION 'Arrangement identity columns are immutable';
  END IF;
  IF NEW.status<>OLD.status THEN
    IF NOT (
      (OLD.status='draft' AND NEW.status IN ('scheduled','published'))
      OR (OLD.status='scheduled' AND NEW.status IN ('draft','published'))
      OR (OLD.status='published' AND NEW.status='superseded')
    ) THEN
      RAISE EXCEPTION 'Illegal arrangement status transition: % -> %', OLD.status, NEW.status;
    END IF;
    IF NEW.status='published'  AND NEW.published_at  IS NULL THEN NEW.published_at  := now(); END IF;
    IF NEW.status='superseded' AND NEW.superseded_at IS NULL THEN NEW.superseded_at := now(); END IF;
  END IF;
  IF OLD.status='published' AND NEW.status='published' THEN
    RAISE EXCEPTION 'Published arrangement % is immutable; use the draft/publish workflow to correct it.', OLD.id;
  END IF;
  RETURN NEW;
END; $fn$;
DROP TRIGGER IF EXISTS trg_arrangements_lifecycle ON ops.arrangements;
CREATE TRIGGER trg_arrangements_lifecycle BEFORE UPDATE ON ops.arrangements
  FOR EACH ROW EXECUTE FUNCTION ops.tg_arrangements_lifecycle();

CREATE OR REPLACE FUNCTION ops.tg_arrangements_no_delete_after_publish()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ops, pg_catalog
AS $fn$
BEGIN
  IF OLD.status IN ('published','superseded') THEN
    RAISE EXCEPTION 'Cannot delete a % arrangement (id=%).', OLD.status, OLD.id;
  END IF;
  RETURN OLD;
END; $fn$;
DROP TRIGGER IF EXISTS trg_arrangements_guard_delete ON ops.arrangements;
CREATE TRIGGER trg_arrangements_guard_delete BEFORE DELETE ON ops.arrangements
  FOR EACH ROW EXECUTE FUNCTION ops.tg_arrangements_no_delete_after_publish();
DROP TRIGGER IF EXISTS trg_arrangements_session_guard_ins ON ops.arrangements;
CREATE TRIGGER trg_arrangements_session_guard_ins BEFORE INSERT ON ops.arrangements
  FOR EACH ROW EXECUTE FUNCTION platform.tg_block_when_session_archived();
DROP TRIGGER IF EXISTS trg_arrangements_session_guard_upd ON ops.arrangements;
CREATE TRIGGER trg_arrangements_session_guard_upd BEFORE UPDATE ON ops.arrangements
  FOR EACH ROW EXECUTE FUNCTION platform.tg_block_when_session_archived();
ALTER TABLE ops.arrangements ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.arrangements FORCE  ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ops.arrangement_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  arrangement_id uuid NOT NULL REFERENCES ops.arrangements(id) ON DELETE CASCADE,
  base_run_id uuid REFERENCES ops.arrangement_runs(id) ON DELETE RESTRICT,
  status ops.draft_status NOT NULL DEFAULT 'open',
  payload jsonb NOT NULL,
  diff jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid NOT NULL REFERENCES identity.persons(id) ON DELETE RESTRICT,
  resolved_at timestamptz,
  resolved_by uuid REFERENCES identity.persons(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_draft_resolution_consistency CHECK ((status='open') = (resolved_at IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_drafts_one_open_per_arrangement
  ON ops.arrangement_drafts (arrangement_id) WHERE status='open';
CREATE INDEX IF NOT EXISTS ix_drafts_lookup
  ON ops.arrangement_drafts (tenant_id, orgunit_id, session_id, status);
DROP TRIGGER IF EXISTS trg_drafts_set_updated_at ON ops.arrangement_drafts;
CREATE TRIGGER trg_drafts_set_updated_at BEFORE UPDATE ON ops.arrangement_drafts
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

CREATE OR REPLACE FUNCTION ops.tg_drafts_terminal_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ops, pg_catalog
AS $fn$
BEGIN
  IF TG_OP='UPDATE' THEN
    IF OLD.status<>'open' THEN
      RAISE EXCEPTION 'Resolved draft % (%): immutable.', OLD.id, OLD.status;
    END IF;
    IF NEW.tenant_id<>OLD.tenant_id OR NEW.orgunit_id<>OLD.orgunit_id
    OR NEW.session_id<>OLD.session_id OR NEW.arrangement_id<>OLD.arrangement_id
    OR NEW.created_by<>OLD.created_by THEN
      RAISE EXCEPTION 'Draft identity/authorship columns are immutable';
    END IF;
    IF NEW.status<>OLD.status AND NEW.status NOT IN ('published','discarded') THEN
      RAISE EXCEPTION 'Illegal draft status transition: % -> %', OLD.status, NEW.status;
    END IF;
    RETURN NEW;
  ELSIF TG_OP='DELETE' THEN
    IF OLD.status<>'open' THEN
      RAISE EXCEPTION 'Cannot delete a % draft (id=%).', OLD.status, OLD.id;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END; $fn$;
DROP TRIGGER IF EXISTS trg_drafts_terminal_upd ON ops.arrangement_drafts;
CREATE TRIGGER trg_drafts_terminal_upd BEFORE UPDATE ON ops.arrangement_drafts
  FOR EACH ROW EXECUTE FUNCTION ops.tg_drafts_terminal_guard();
DROP TRIGGER IF EXISTS trg_drafts_terminal_del ON ops.arrangement_drafts;
CREATE TRIGGER trg_drafts_terminal_del BEFORE DELETE ON ops.arrangement_drafts
  FOR EACH ROW EXECUTE FUNCTION ops.tg_drafts_terminal_guard();
DROP TRIGGER IF EXISTS trg_drafts_session_guard_ins ON ops.arrangement_drafts;
CREATE TRIGGER trg_drafts_session_guard_ins BEFORE INSERT ON ops.arrangement_drafts
  FOR EACH ROW EXECUTE FUNCTION platform.tg_block_when_session_archived();
DROP TRIGGER IF EXISTS trg_drafts_session_guard_upd ON ops.arrangement_drafts;
CREATE TRIGGER trg_drafts_session_guard_upd BEFORE UPDATE ON ops.arrangement_drafts
  FOR EACH ROW EXECUTE FUNCTION platform.tg_block_when_session_archived();

CREATE OR REPLACE FUNCTION ops.tg_drafts_parent_consistency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ops, pg_catalog
AS $fn$
DECLARE v_tenant uuid; v_org uuid; v_session uuid;
BEGIN
  SELECT tenant_id, orgunit_id, session_id INTO v_tenant, v_org, v_session
    FROM ops.arrangements WHERE id = NEW.arrangement_id;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Arrangement % not found', NEW.arrangement_id;
  END IF;
  IF NEW.tenant_id<>v_tenant OR NEW.orgunit_id<>v_org OR NEW.session_id<>v_session THEN
    RAISE EXCEPTION 'Draft tenant/orgunit/session must match parent arrangement %', NEW.arrangement_id;
  END IF;
  RETURN NEW;
END; $fn$;
DROP TRIGGER IF EXISTS trg_drafts_parent_ins ON ops.arrangement_drafts;
CREATE TRIGGER trg_drafts_parent_ins BEFORE INSERT ON ops.arrangement_drafts
  FOR EACH ROW EXECUTE FUNCTION ops.tg_drafts_parent_consistency();
ALTER TABLE ops.arrangement_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.arrangement_drafts FORCE  ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ops.weekly_sub_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  teacher_person_id uuid NOT NULL REFERENCES identity.persons(id) ON DELETE RESTRICT,
  arrangement_id uuid NOT NULL REFERENCES ops.arrangements(id) ON DELETE RESTRICT,
  arrangement_date date NOT NULL,
  week_start date NOT NULL,
  period integer NOT NULL CHECK (period BETWEEN 1 AND 20),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_week_start_is_monday CHECK (extract(isodow from week_start) = 1),
  CONSTRAINT ck_week_covers_date
    CHECK (arrangement_date >= week_start AND arrangement_date < week_start + interval '7 days'),
  CONSTRAINT ux_ledger_no_double_count
    UNIQUE (tenant_id, orgunit_id, session_id, teacher_person_id, arrangement_date, period)
);
CREATE INDEX IF NOT EXISTS ix_ledger_week
  ON ops.weekly_sub_ledger (tenant_id, orgunit_id, session_id, teacher_person_id, week_start);
CREATE INDEX IF NOT EXISTS ix_ledger_arrangement ON ops.weekly_sub_ledger (arrangement_id);
DROP TRIGGER IF EXISTS trg_ledger_no_update ON ops.weekly_sub_ledger;
CREATE TRIGGER trg_ledger_no_update BEFORE UPDATE ON ops.weekly_sub_ledger
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();
DROP TRIGGER IF EXISTS trg_ledger_session_guard_ins ON ops.weekly_sub_ledger;
CREATE TRIGGER trg_ledger_session_guard_ins BEFORE INSERT ON ops.weekly_sub_ledger
  FOR EACH ROW EXECUTE FUNCTION platform.tg_block_when_session_archived();
ALTER TABLE ops.weekly_sub_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.weekly_sub_ledger FORCE  ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ops.weekly_sub_count (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  orgunit_id uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  teacher_person_id uuid NOT NULL REFERENCES identity.persons(id) ON DELETE RESTRICT,
  week_start date NOT NULL,
  sub_periods_count integer NOT NULL DEFAULT 0 CHECK (sub_periods_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_count_week_monday CHECK (extract(isodow from week_start) = 1),
  CONSTRAINT ux_count_teacher_week
    UNIQUE (tenant_id, orgunit_id, session_id, teacher_person_id, week_start)
);
CREATE INDEX IF NOT EXISTS ix_count_week
  ON ops.weekly_sub_count (tenant_id, orgunit_id, session_id, week_start);
DROP TRIGGER IF EXISTS trg_count_set_updated_at ON ops.weekly_sub_count;
CREATE TRIGGER trg_count_set_updated_at BEFORE UPDATE ON ops.weekly_sub_count
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

CREATE OR REPLACE FUNCTION ops.tg_ledger_apply_count()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ops, pg_catalog
AS $fn$
BEGIN
  INSERT INTO ops.weekly_sub_count AS c
    (tenant_id, orgunit_id, session_id, teacher_person_id, week_start, sub_periods_count)
  VALUES (NEW.tenant_id, NEW.orgunit_id, NEW.session_id,
          NEW.teacher_person_id, NEW.week_start, 1)
  ON CONFLICT (tenant_id, orgunit_id, session_id, teacher_person_id, week_start)
  DO UPDATE SET sub_periods_count = c.sub_periods_count + 1, updated_at = now();
  RETURN NEW;
END; $fn$;
DROP TRIGGER IF EXISTS trg_ledger_apply_count ON ops.weekly_sub_ledger;
CREATE TRIGGER trg_ledger_apply_count AFTER INSERT ON ops.weekly_sub_ledger
  FOR EACH ROW EXECUTE FUNCTION ops.tg_ledger_apply_count();
ALTER TABLE ops.weekly_sub_count ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.weekly_sub_count FORCE  ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA ops TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  ops.arrangements, ops.arrangement_runs, ops.arrangement_drafts,
  ops.weekly_sub_ledger, ops.weekly_sub_count TO authenticated;
GRANT ALL ON
  ops.arrangements, ops.arrangement_runs, ops.arrangement_drafts,
  ops.weekly_sub_ledger, ops.weekly_sub_count TO service_role;

DO $verify$
DECLARE n int;
BEGIN
  PERFORM 1 FROM pg_type WHERE typname='arrangement_status' AND typnamespace='ops'::regnamespace;
  IF NOT FOUND THEN RAISE EXCEPTION 'M5: ops.arrangement_status missing'; END IF;
  PERFORM 1 FROM pg_type WHERE typname='draft_status' AND typnamespace='ops'::regnamespace;
  IF NOT FOUND THEN RAISE EXCEPTION 'M5: ops.draft_status missing'; END IF;

  SELECT count(*) INTO n FROM pg_tables WHERE schemaname='ops'
    AND tablename IN ('arrangements','arrangement_runs','arrangement_drafts',
                      'weekly_sub_ledger','weekly_sub_count');
  IF n<>5 THEN RAISE EXCEPTION 'M5: expected 5 ops tables, found %', n; END IF;

  PERFORM 1 FROM pg_indexes WHERE schemaname='ops' AND indexname='ux_arrangements_one_published_per_day';
  IF NOT FOUND THEN RAISE EXCEPTION 'M5: single-published invariant missing'; END IF;
  PERFORM 1 FROM pg_indexes WHERE schemaname='ops' AND indexname='ux_drafts_one_open_per_arrangement';
  IF NOT FOUND THEN RAISE EXCEPTION 'M5: single-open-draft invariant missing'; END IF;
  PERFORM 1 FROM pg_indexes WHERE schemaname='ops' AND indexname='ux_arrangement_runs_deterministic';
  IF NOT FOUND THEN RAISE EXCEPTION 'M5: deterministic-run uniqueness missing'; END IF;

  SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
    WHERE ns.nspname='ops' AND c.relkind='r'
      AND c.relname IN ('arrangements','arrangement_runs','arrangement_drafts',
                        'weekly_sub_ledger','weekly_sub_count')
      AND (c.relrowsecurity=false OR c.relforcerowsecurity=false);
  IF n<>0 THEN RAISE EXCEPTION 'M5: RLS not enabled+forced on % ops tables', n; END IF;

  PERFORM 1 FROM pg_trigger WHERE tgname='trg_arrangements_lifecycle' AND NOT tgisinternal;
  IF NOT FOUND THEN RAISE EXCEPTION 'M5: arrangements lifecycle trigger missing'; END IF;
  PERFORM 1 FROM pg_trigger WHERE tgname='trg_ledger_apply_count' AND NOT tgisinternal;
  IF NOT FOUND THEN RAISE EXCEPTION 'M5: ledger→count trigger missing'; END IF;
  PERFORM 1 FROM pg_trigger WHERE tgname='trg_arrangement_runs_no_update' AND NOT tgisinternal;
  IF NOT FOUND THEN RAISE EXCEPTION 'M5: run append-only trigger missing'; END IF;

  RAISE NOTICE 'M5 Operations verification OK';
END $verify$;

INSERT INTO platform.schema_migration_log (name, checksum, sql_text, notes)
VALUES ('M5-operations',
        md5('M5-operations-v1'),
        'See migration source in supabase/migrations.',
        'Operations bounded context: arrangements, runs, drafts, weekly sub ledger/count.');
