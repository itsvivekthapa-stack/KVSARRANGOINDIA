
BEGIN;

-- =====================================================================
-- 0. Types
-- =====================================================================
CREATE TYPE academic.session_state AS ENUM ('draft','active','closing','archived');

-- =====================================================================
-- 1. academic.sessions
-- =====================================================================
CREATE TABLE academic.sessions (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 uuid NOT NULL REFERENCES tenancy.tenants(id)  ON DELETE RESTRICT,
  orgunit_id                uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  code                      text NOT NULL,
  state                     academic.session_state NOT NULL DEFAULT 'draft',
  calendar_kind             text NOT NULL DEFAULT 'standard',
  starts_on                 date NOT NULL,
  ends_on                   date NOT NULL,
  activated_at              timestamptz,
  closing_started_at        timestamptz,
  archived_at               timestamptz,
  rollover_from_session_id  uuid REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  rollover_finalized_at     timestamptz,
  health_check_passed_at    timestamptz,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_sessions_dates CHECK (ends_on > starts_on),
  CONSTRAINT ck_sessions_code_nonempty CHECK (length(btrim(code)) > 0),
  CONSTRAINT ck_sessions_calendar_kind CHECK (calendar_kind IN ('standard','pilot','custom'))
);

GRANT SELECT, INSERT, UPDATE, DELETE ON academic.sessions TO authenticated;
GRANT ALL ON academic.sessions TO service_role;

ALTER TABLE academic.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic.sessions FORCE  ROW LEVEL SECURITY;

CREATE UNIQUE INDEX uq_sessions_code ON academic.sessions (tenant_id, orgunit_id, code);
CREATE UNIQUE INDEX uq_sessions_one_active
  ON academic.sessions (tenant_id, orgunit_id) WHERE state = 'active';
CREATE INDEX ix_sessions_tenant_state ON academic.sessions (tenant_id, state);
CREATE INDEX ix_sessions_rollover_from ON academic.sessions (rollover_from_session_id)
  WHERE rollover_from_session_id IS NOT NULL;

CREATE TRIGGER trg_sessions_updated_at
  BEFORE UPDATE ON academic.sessions
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

-- Tenancy consistency: session.orgunit.tenant_id must match session.tenant_id; tenant/orgunit immutable
CREATE OR REPLACE FUNCTION academic.tg_sessions_tenancy_consistency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = academic, tenancy, public
AS $$
DECLARE v_ou_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_ou_tenant FROM tenancy.orgunits WHERE id = NEW.orgunit_id;
  IF v_ou_tenant IS NULL THEN
    RAISE EXCEPTION 'academic.sessions.orgunit_id % not found', NEW.orgunit_id
      USING ERRCODE='foreign_key_violation';
  END IF;
  IF v_ou_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'academic.sessions tenancy mismatch: session.tenant_id=% orgunit.tenant_id=%',
      NEW.tenant_id, v_ou_tenant USING ERRCODE='check_violation';
  END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.tenant_id <> NEW.tenant_id THEN
      RAISE EXCEPTION 'academic.sessions.tenant_id is immutable' USING ERRCODE='check_violation';
    END IF;
    IF OLD.orgunit_id <> NEW.orgunit_id THEN
      RAISE EXCEPTION 'academic.sessions.orgunit_id is immutable' USING ERRCODE='check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sessions_tenancy_consistency
  BEFORE INSERT OR UPDATE ON academic.sessions
  FOR EACH ROW EXECUTE FUNCTION academic.tg_sessions_tenancy_consistency();

-- State machine + health gate + archival stamping (Physical §14, §19)
CREATE OR REPLACE FUNCTION academic.tg_sessions_validate_lifecycle()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = academic, public
AS $$
DECLARE
  v_allowed boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.state <> OLD.state THEN
    -- Allowed forward transitions
    IF (OLD.state = 'draft'    AND NEW.state = 'active')
    OR (OLD.state = 'active'   AND NEW.state = 'closing')
    OR (OLD.state = 'closing'  AND NEW.state = 'archived')
    THEN v_allowed := true;
    END IF;
    -- Allowed reverse transition (rollback), only while rollover not finalized
    IF OLD.state = 'active' AND NEW.state = 'draft'
       AND NEW.rollover_finalized_at IS NULL
       AND OLD.rollover_finalized_at IS NULL
    THEN v_allowed := true;
    END IF;

    IF NOT v_allowed THEN
      RAISE EXCEPTION 'academic.sessions invalid state transition % -> %', OLD.state, NEW.state
        USING ERRCODE='check_violation';
    END IF;

    -- Health gate: draft -> active requires recent health check
    IF OLD.state = 'draft' AND NEW.state = 'active' THEN
      IF NEW.health_check_passed_at IS NULL
         OR NEW.health_check_passed_at < (now() - interval '24 hours') THEN
        RAISE EXCEPTION 'academic.sessions cannot activate without recent health_check_passed_at (<24h)'
          USING ERRCODE='check_violation';
      END IF;
      NEW.activated_at := COALESCE(NEW.activated_at, now());
    END IF;

    IF OLD.state = 'active' AND NEW.state = 'closing' THEN
      NEW.closing_started_at := COALESCE(NEW.closing_started_at, now());
    END IF;

    IF OLD.state = 'closing' AND NEW.state = 'archived' THEN
      NEW.archived_at := COALESCE(NEW.archived_at, now());
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sessions_validate_lifecycle
  BEFORE UPDATE ON academic.sessions
  FOR EACH ROW EXECUTE FUNCTION academic.tg_sessions_validate_lifecycle();

-- Archived immutability (ADR-014 amendment 3): block updates other than transitions we already vetted
-- Specifically: once state='archived', row is frozen; and no delete.
CREATE OR REPLACE FUNCTION academic.tg_sessions_archived_immutable()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = academic, public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.state = 'archived' THEN
      RAISE EXCEPTION 'academic.sessions row is archived and cannot be deleted'
        USING ERRCODE='check_violation';
    END IF;
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.state = 'archived' THEN
      RAISE EXCEPTION 'academic.sessions row is archived and is logically immutable'
        USING ERRCODE='check_violation';
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sessions_archived_immutable_u
  BEFORE UPDATE ON academic.sessions
  FOR EACH ROW EXECUTE FUNCTION academic.tg_sessions_archived_immutable();
CREATE TRIGGER trg_sessions_archived_immutable_d
  BEFORE DELETE ON academic.sessions
  FOR EACH ROW EXECUTE FUNCTION academic.tg_sessions_archived_immutable();

-- =====================================================================
-- 2. Deferred FK: identity.person_roles.session_id → academic.sessions(id)
-- =====================================================================
ALTER TABLE identity.person_roles
  ADD CONSTRAINT fk_person_roles_session
  FOREIGN KEY (session_id) REFERENCES academic.sessions(id) ON DELETE RESTRICT;

-- =====================================================================
-- 3. Master data: subjects, rooms, sections (+ versions tables per LDM §22)
-- =====================================================================

-- Reusable tenancy-consistency trigger fn for academic master data
CREATE OR REPLACE FUNCTION academic.tg_master_tenancy_consistency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = academic, tenancy, public
AS $$
DECLARE v_ou_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_ou_tenant FROM tenancy.orgunits WHERE id = NEW.orgunit_id;
  IF v_ou_tenant IS NULL THEN
    RAISE EXCEPTION '%.orgunit_id % not found', TG_TABLE_NAME, NEW.orgunit_id
      USING ERRCODE='foreign_key_violation';
  END IF;
  IF v_ou_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION '%: tenancy mismatch row.tenant_id=% orgunit.tenant_id=%',
      TG_TABLE_NAME, NEW.tenant_id, v_ou_tenant USING ERRCODE='check_violation';
  END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.tenant_id <> NEW.tenant_id THEN
      RAISE EXCEPTION '%.tenant_id is immutable', TG_TABLE_NAME USING ERRCODE='check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- --- subjects ---
CREATE TABLE academic.subjects (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenancy.tenants(id)  ON DELETE RESTRICT,
  orgunit_id   uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  code         text NOT NULL,
  display_name text NOT NULL,
  status       text NOT NULL DEFAULT 'active',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_subjects_status CHECK (status IN ('active','inactive')),
  CONSTRAINT ck_subjects_code_nonempty CHECK (length(btrim(code)) > 0),
  CONSTRAINT ck_subjects_display_name_nonempty CHECK (length(btrim(display_name)) > 0)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON academic.subjects TO authenticated;
GRANT ALL ON academic.subjects TO service_role;
ALTER TABLE academic.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic.subjects FORCE  ROW LEVEL SECURITY;
CREATE UNIQUE INDEX uq_subjects_code ON academic.subjects (tenant_id, orgunit_id, code);
CREATE INDEX ix_subjects_tenant_status ON academic.subjects (tenant_id, status);
CREATE TRIGGER trg_subjects_updated_at BEFORE UPDATE ON academic.subjects
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();
CREATE TRIGGER trg_subjects_tenancy_consistency
  BEFORE INSERT OR UPDATE ON academic.subjects
  FOR EACH ROW EXECUTE FUNCTION academic.tg_master_tenancy_consistency();

-- --- rooms ---
CREATE TABLE academic.rooms (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenancy.tenants(id)  ON DELETE RESTRICT,
  orgunit_id   uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  code         text NOT NULL,
  display_name text NOT NULL,
  status       text NOT NULL DEFAULT 'active',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_rooms_status CHECK (status IN ('active','inactive')),
  CONSTRAINT ck_rooms_code_nonempty CHECK (length(btrim(code)) > 0),
  CONSTRAINT ck_rooms_display_name_nonempty CHECK (length(btrim(display_name)) > 0)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON academic.rooms TO authenticated;
GRANT ALL ON academic.rooms TO service_role;
ALTER TABLE academic.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic.rooms FORCE  ROW LEVEL SECURITY;
CREATE UNIQUE INDEX uq_rooms_code ON academic.rooms (tenant_id, orgunit_id, code);
CREATE INDEX ix_rooms_tenant_status ON academic.rooms (tenant_id, status);
CREATE TRIGGER trg_rooms_updated_at BEFORE UPDATE ON academic.rooms
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();
CREATE TRIGGER trg_rooms_tenancy_consistency
  BEFORE INSERT OR UPDATE ON academic.rooms
  FOR EACH ROW EXECUTE FUNCTION academic.tg_master_tenancy_consistency();

-- --- sections ---
CREATE TABLE academic.sections (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenancy.tenants(id)  ON DELETE RESTRICT,
  orgunit_id   uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  code         text NOT NULL,
  display_name text NOT NULL,
  status       text NOT NULL DEFAULT 'active',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_sections_status CHECK (status IN ('active','inactive')),
  CONSTRAINT ck_sections_code_nonempty CHECK (length(btrim(code)) > 0),
  CONSTRAINT ck_sections_display_name_nonempty CHECK (length(btrim(display_name)) > 0)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON academic.sections TO authenticated;
GRANT ALL ON academic.sections TO service_role;
ALTER TABLE academic.sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic.sections FORCE  ROW LEVEL SECURITY;
CREATE UNIQUE INDEX uq_sections_code ON academic.sections (tenant_id, orgunit_id, code);
CREATE INDEX ix_sections_tenant_status ON academic.sections (tenant_id, status);
CREATE TRIGGER trg_sections_updated_at BEFORE UPDATE ON academic.sections
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();
CREATE TRIGGER trg_sections_tenancy_consistency
  BEFORE INSERT OR UPDATE ON academic.sections
  FOR EACH ROW EXECUTE FUNCTION academic.tg_master_tenancy_consistency();

-- --- versions tables (LDM §22 append-only) ---
CREATE TABLE academic.subject_versions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id     uuid NOT NULL REFERENCES academic.subjects(id) ON DELETE RESTRICT,
  tenant_id      uuid NOT NULL,
  effective_from date NOT NULL,
  effective_to   date,
  display_name   text NOT NULL,
  status         text NOT NULL,
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_subject_versions_range CHECK (effective_to IS NULL OR effective_to > effective_from)
);
GRANT SELECT, INSERT ON academic.subject_versions TO authenticated;
GRANT ALL ON academic.subject_versions TO service_role;
ALTER TABLE academic.subject_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic.subject_versions FORCE  ROW LEVEL SECURITY;
CREATE INDEX ix_subject_versions_subject ON academic.subject_versions (subject_id, effective_from);
CREATE TRIGGER trg_subject_versions_no_update BEFORE UPDATE ON academic.subject_versions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();
CREATE TRIGGER trg_subject_versions_no_delete BEFORE DELETE ON academic.subject_versions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_delete();

CREATE TABLE academic.room_versions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id        uuid NOT NULL REFERENCES academic.rooms(id) ON DELETE RESTRICT,
  tenant_id      uuid NOT NULL,
  effective_from date NOT NULL,
  effective_to   date,
  display_name   text NOT NULL,
  status         text NOT NULL,
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_room_versions_range CHECK (effective_to IS NULL OR effective_to > effective_from)
);
GRANT SELECT, INSERT ON academic.room_versions TO authenticated;
GRANT ALL ON academic.room_versions TO service_role;
ALTER TABLE academic.room_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic.room_versions FORCE  ROW LEVEL SECURITY;
CREATE INDEX ix_room_versions_room ON academic.room_versions (room_id, effective_from);
CREATE TRIGGER trg_room_versions_no_update BEFORE UPDATE ON academic.room_versions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();
CREATE TRIGGER trg_room_versions_no_delete BEFORE DELETE ON academic.room_versions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_delete();

CREATE TABLE academic.section_versions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id     uuid NOT NULL REFERENCES academic.sections(id) ON DELETE RESTRICT,
  tenant_id      uuid NOT NULL,
  effective_from date NOT NULL,
  effective_to   date,
  display_name   text NOT NULL,
  status         text NOT NULL,
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_section_versions_range CHECK (effective_to IS NULL OR effective_to > effective_from)
);
GRANT SELECT, INSERT ON academic.section_versions TO authenticated;
GRANT ALL ON academic.section_versions TO service_role;
ALTER TABLE academic.section_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic.section_versions FORCE  ROW LEVEL SECURITY;
CREATE INDEX ix_section_versions_section ON academic.section_versions (section_id, effective_from);
CREATE TRIGGER trg_section_versions_no_update BEFORE UPDATE ON academic.section_versions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();
CREATE TRIGGER trg_section_versions_no_delete BEFORE DELETE ON academic.section_versions
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_delete();

-- =====================================================================
-- 4. academic.timetables (aggregate root)
-- =====================================================================
CREATE TABLE academic.timetables (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenancy.tenants(id)  ON DELETE RESTRICT,
  orgunit_id        uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  session_id        uuid NOT NULL REFERENCES academic.sessions(id) ON DELETE RESTRICT,
  section_id        uuid NOT NULL REFERENCES academic.sections(id) ON DELETE RESTRICT,
  state             text NOT NULL DEFAULT 'draft',
  published_at      timestamptz,
  superseded_by_id  uuid REFERENCES academic.timetables(id) ON DELETE RESTRICT,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_timetables_state CHECK (state IN ('draft','published','superseded')),
  CONSTRAINT ck_timetables_published_stamp
    CHECK ((state = 'published') = (published_at IS NOT NULL) OR state = 'superseded')
);
GRANT SELECT, INSERT, UPDATE, DELETE ON academic.timetables TO authenticated;
GRANT ALL ON academic.timetables TO service_role;
ALTER TABLE academic.timetables ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic.timetables FORCE  ROW LEVEL SECURITY;

CREATE UNIQUE INDEX uq_timetables_published
  ON academic.timetables (tenant_id, orgunit_id, session_id, section_id)
  WHERE state = 'published';
CREATE INDEX ix_timetables_session_section
  ON academic.timetables (tenant_id, orgunit_id, session_id, section_id, state);
CREATE INDEX ix_timetables_superseded_by
  ON academic.timetables (superseded_by_id) WHERE superseded_by_id IS NOT NULL;

CREATE TRIGGER trg_timetables_updated_at BEFORE UPDATE ON academic.timetables
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

-- Full tenancy + session parity for timetables
CREATE OR REPLACE FUNCTION academic.tg_timetables_consistency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = academic, tenancy, public
AS $$
DECLARE
  v_ou_tenant       uuid;
  v_sess_tenant     uuid;
  v_sess_orgunit    uuid;
  v_sess_state      academic.session_state;
  v_section_tenant  uuid;
  v_section_orgunit uuid;
BEGIN
  SELECT tenant_id INTO v_ou_tenant FROM tenancy.orgunits WHERE id = NEW.orgunit_id;
  SELECT tenant_id, orgunit_id, state INTO v_sess_tenant, v_sess_orgunit, v_sess_state
    FROM academic.sessions WHERE id = NEW.session_id;
  SELECT tenant_id, orgunit_id INTO v_section_tenant, v_section_orgunit
    FROM academic.sections WHERE id = NEW.section_id;

  IF v_ou_tenant IS NULL       THEN RAISE EXCEPTION 'timetables.orgunit not found' USING ERRCODE='foreign_key_violation'; END IF;
  IF v_sess_tenant IS NULL     THEN RAISE EXCEPTION 'timetables.session not found' USING ERRCODE='foreign_key_violation'; END IF;
  IF v_section_tenant IS NULL  THEN RAISE EXCEPTION 'timetables.section not found' USING ERRCODE='foreign_key_violation'; END IF;

  IF NEW.tenant_id <> v_ou_tenant OR NEW.tenant_id <> v_sess_tenant OR NEW.tenant_id <> v_section_tenant THEN
    RAISE EXCEPTION 'timetables tenancy mismatch' USING ERRCODE='check_violation';
  END IF;
  IF NEW.orgunit_id <> v_sess_orgunit OR NEW.orgunit_id <> v_section_orgunit THEN
    RAISE EXCEPTION 'timetables orgunit mismatch across session/section' USING ERRCODE='check_violation';
  END IF;

  -- Block any INSERT/UPDATE against an archived session
  IF v_sess_state = 'archived' THEN
    RAISE EXCEPTION 'timetables: parent session is archived' USING ERRCODE='check_violation';
  END IF;

  IF TG_OP='UPDATE' THEN
    IF OLD.tenant_id  <> NEW.tenant_id  THEN RAISE EXCEPTION 'timetables.tenant_id immutable'  USING ERRCODE='check_violation'; END IF;
    IF OLD.orgunit_id <> NEW.orgunit_id THEN RAISE EXCEPTION 'timetables.orgunit_id immutable' USING ERRCODE='check_violation'; END IF;
    IF OLD.session_id <> NEW.session_id THEN RAISE EXCEPTION 'timetables.session_id immutable' USING ERRCODE='check_violation'; END IF;
    IF OLD.section_id <> NEW.section_id THEN RAISE EXCEPTION 'timetables.section_id immutable' USING ERRCODE='check_violation'; END IF;

    -- Published stamping
    IF NEW.state='published' AND OLD.state<>'published' THEN
      NEW.published_at := COALESCE(NEW.published_at, now());
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_timetables_consistency
  BEFORE INSERT OR UPDATE ON academic.timetables
  FOR EACH ROW EXECUTE FUNCTION academic.tg_timetables_consistency();

-- Published timetables cannot be deleted (drafts may)
CREATE OR REPLACE FUNCTION academic.tg_timetables_delete_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = academic, public
AS $$
BEGIN
  IF OLD.state IN ('published','superseded') THEN
    RAISE EXCEPTION 'timetables in state % cannot be deleted', OLD.state
      USING ERRCODE='check_violation';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_timetables_delete_guard
  BEFORE DELETE ON academic.timetables
  FOR EACH ROW EXECUTE FUNCTION academic.tg_timetables_delete_guard();

-- =====================================================================
-- 5. academic.timetable_slots
-- =====================================================================
CREATE TABLE academic.timetable_slots (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL,
  orgunit_id        uuid NOT NULL,
  session_id        uuid NOT NULL,
  timetable_id      uuid NOT NULL REFERENCES academic.timetables(id) ON DELETE CASCADE,
  day_of_week       smallint NOT NULL,
  period            smallint NOT NULL,
  subject_id        uuid REFERENCES academic.subjects(id) ON DELETE RESTRICT,
  teacher_person_id uuid REFERENCES identity.persons(id)  ON DELETE RESTRICT,
  room_id           uuid REFERENCES academic.rooms(id)    ON DELETE RESTRICT,
  is_free           boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_timetable_slots_day    CHECK (day_of_week BETWEEN 1 AND 7),
  CONSTRAINT ck_timetable_slots_period CHECK (period BETWEEN 1 AND 20),
  CONSTRAINT ck_timetable_slots_free_or_subject
    CHECK (is_free = true OR subject_id IS NOT NULL)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON academic.timetable_slots TO authenticated;
GRANT ALL ON academic.timetable_slots TO service_role;
ALTER TABLE academic.timetable_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic.timetable_slots FORCE  ROW LEVEL SECURITY;

CREATE UNIQUE INDEX uq_timetable_slots_slot
  ON academic.timetable_slots (timetable_id, day_of_week, period);
CREATE INDEX ix_timetable_slots_teacher
  ON academic.timetable_slots (tenant_id, orgunit_id, session_id, teacher_person_id)
  WHERE teacher_person_id IS NOT NULL;
CREATE INDEX ix_timetable_slots_room
  ON academic.timetable_slots (tenant_id, orgunit_id, session_id, room_id)
  WHERE room_id IS NOT NULL;

CREATE TRIGGER trg_timetable_slots_updated_at BEFORE UPDATE ON academic.timetable_slots
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

-- Denormalization parity: slot columns must match parent timetable
CREATE OR REPLACE FUNCTION academic.tg_timetable_slots_consistency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = academic, identity, public
AS $$
DECLARE
  v_tt_tenant  uuid;
  v_tt_orgunit uuid;
  v_tt_session uuid;
  v_tt_state   text;
  v_subj_tenant uuid;
  v_room_tenant uuid;
  v_person_tenant uuid;
  v_person_orgunit uuid;
BEGIN
  SELECT tenant_id, orgunit_id, session_id, state
    INTO v_tt_tenant, v_tt_orgunit, v_tt_session, v_tt_state
    FROM academic.timetables WHERE id = NEW.timetable_id;

  IF v_tt_tenant IS NULL THEN
    RAISE EXCEPTION 'timetable_slots.timetable_id not found' USING ERRCODE='foreign_key_violation';
  END IF;

  IF NEW.tenant_id <> v_tt_tenant OR NEW.orgunit_id <> v_tt_orgunit OR NEW.session_id <> v_tt_session THEN
    RAISE EXCEPTION 'timetable_slots denorm mismatch with parent timetable' USING ERRCODE='check_violation';
  END IF;

  -- Published/superseded timetables are immutable at slot level
  IF TG_OP IN ('UPDATE','INSERT') AND v_tt_state IN ('published','superseded') THEN
    RAISE EXCEPTION 'timetable_slots: parent timetable is % and cannot be modified', v_tt_state
      USING ERRCODE='check_violation';
  END IF;

  IF NEW.subject_id IS NOT NULL THEN
    SELECT tenant_id INTO v_subj_tenant FROM academic.subjects WHERE id = NEW.subject_id;
    IF v_subj_tenant IS NULL OR v_subj_tenant <> NEW.tenant_id THEN
      RAISE EXCEPTION 'timetable_slots.subject tenancy mismatch' USING ERRCODE='check_violation';
    END IF;
  END IF;
  IF NEW.room_id IS NOT NULL THEN
    SELECT tenant_id INTO v_room_tenant FROM academic.rooms WHERE id = NEW.room_id;
    IF v_room_tenant IS NULL OR v_room_tenant <> NEW.tenant_id THEN
      RAISE EXCEPTION 'timetable_slots.room tenancy mismatch' USING ERRCODE='check_violation';
    END IF;
  END IF;
  IF NEW.teacher_person_id IS NOT NULL THEN
    SELECT tenant_id, orgunit_id INTO v_person_tenant, v_person_orgunit
      FROM identity.persons WHERE id = NEW.teacher_person_id;
    IF v_person_tenant IS NULL OR v_person_tenant <> NEW.tenant_id THEN
      RAISE EXCEPTION 'timetable_slots.teacher tenancy mismatch' USING ERRCODE='check_violation';
    END IF;
  END IF;

  IF TG_OP='UPDATE' THEN
    IF OLD.timetable_id <> NEW.timetable_id THEN
      RAISE EXCEPTION 'timetable_slots.timetable_id immutable' USING ERRCODE='check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_timetable_slots_consistency
  BEFORE INSERT OR UPDATE ON academic.timetable_slots
  FOR EACH ROW EXECUTE FUNCTION academic.tg_timetable_slots_consistency();

-- =====================================================================
-- 6. Migration ledger
-- =====================================================================
INSERT INTO platform.schema_migration_log (name, checksum, sql_text, notes)
VALUES (
  'v2_050_academic',
  'm4-academic-v1',
  'CREATE academic.session_state, academic.sessions, master data (subjects/rooms/sections + versions), academic.timetables, academic.timetable_slots; add FK identity.person_roles.session_id -> academic.sessions',
  'Milestone 4: Academic bounded context (ADR-014). RLS default-deny pending M9.'
)
ON CONFLICT (name, checksum) DO NOTHING;

-- =====================================================================
-- VERIFICATION
-- =====================================================================
DO $verify$
DECLARE
  v_name text; v_count int;
BEGIN
  -- Enum
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
                 WHERE n.nspname='academic' AND t.typname='session_state') THEN
    RAISE EXCEPTION 'M4 verify: academic.session_state enum missing';
  END IF;

  -- Tables
  FOREACH v_name IN ARRAY ARRAY[
    'sessions','subjects','rooms','sections',
    'subject_versions','room_versions','section_versions',
    'timetables','timetable_slots'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables
                   WHERE table_schema='academic' AND table_name=v_name) THEN
      RAISE EXCEPTION 'M4 verify: missing table academic.%', v_name;
    END IF;
  END LOOP;

  -- RLS forced everywhere in academic
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='academic' AND c.relkind='r'
      AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)
  ) THEN
    RAISE EXCEPTION 'M4 verify: RLS not enabled+forced on all academic tables';
  END IF;

  -- Unique indexes
  FOREACH v_name IN ARRAY ARRAY[
    'uq_sessions_code','uq_sessions_one_active',
    'uq_subjects_code','uq_rooms_code','uq_sections_code',
    'uq_timetables_published','uq_timetable_slots_slot'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='academic' AND indexname=v_name) THEN
      RAISE EXCEPTION 'M4 verify: missing unique index academic.%', v_name;
    END IF;
  END LOOP;

  -- Lifecycle triggers
  FOREACH v_name IN ARRAY ARRAY[
    'trg_sessions_validate_lifecycle',
    'trg_sessions_archived_immutable_u',
    'trg_sessions_archived_immutable_d',
    'trg_sessions_tenancy_consistency',
    'trg_timetables_consistency',
    'trg_timetables_delete_guard',
    'trg_timetable_slots_consistency'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='academic' AND t.tgname=v_name
    ) THEN
      RAISE EXCEPTION 'M4 verify: missing trigger %', v_name;
    END IF;
  END LOOP;

  -- FK from identity.person_roles.session_id
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname='fk_person_roles_session'
  ) THEN
    RAISE EXCEPTION 'M4 verify: fk_person_roles_session missing';
  END IF;

  -- Version tables append-only (prevent_update + prevent_delete triggers)
  SELECT count(*) INTO v_count FROM pg_trigger t
    JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='academic' AND (t.tgname LIKE '%_no_update' OR t.tgname LIKE '%_no_delete');
  IF v_count < 6 THEN
    RAISE EXCEPTION 'M4 verify: append-only triggers on version tables missing (found %)', v_count;
  END IF;

  RAISE NOTICE 'M4 Academic verification OK';
END
$verify$;

COMMIT;
