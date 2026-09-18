
-- =====================================================================
-- Milestone 1 — Substrate
-- Version 2 foundation. Idempotent. Forward-only.
-- Traceability: Physical §1 (schemas), §3 (Data API), §28 (extensions),
-- §29 (evolution), §31 (backup/PITR), §32 (SQL standards).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Extensions (physical §28). All IF NOT EXISTS; fallbacks documented
--    in DATABASE_DESIGN_PHYSICAL.md §28 if a hosting env blocks any.
-- ---------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS ltree;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------------------------------------------------------------------
-- 2. Schemas (physical §1). Nine bounded contexts.
-- ---------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS platform;
CREATE SCHEMA IF NOT EXISTS tenancy;
CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS academic;
CREATE SCHEMA IF NOT EXISTS ops;
CREATE SCHEMA IF NOT EXISTS ingestion;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS metrics;
CREATE SCHEMA IF NOT EXISTS migration_v1;

COMMENT ON SCHEMA platform     IS 'Cross-cutting infrastructure: migration ledger, feature flags, shared utilities.';
COMMENT ON SCHEMA tenancy      IS 'Tenants and OrgUnit tree (ADR-008, ADR-010).';
COMMENT ON SCHEMA identity     IS 'Principals, roles, role assignments, governance grants (ADR-011).';
COMMENT ON SCHEMA academic     IS 'AcademicSession, sections, subjects, rooms, teachers (ADR-014, LDM §5).';
COMMENT ON SCHEMA ops          IS 'Timetables, arrangements, weekly ledgers, drafts (LDM §5).';
COMMENT ON SCHEMA ingestion    IS 'AI ingestion candidates and validation (ADR-013).';
COMMENT ON SCHEMA audit        IS 'Append-only audit events and break-glass log (ADR-012 A2, A4).';
COMMENT ON SCHEMA metrics      IS 'Append-only data-quality and perf metrics (LDM §26).';
COMMENT ON SCHEMA migration_v1 IS 'Frozen v1 archive per-school snapshots (ADR-005).';

-- Baseline grants: signed-in users may reference the schemas (individual
-- table grants are declared per milestone). service_role gets everything.
-- Deliberately NO USAGE grant to anon — v2 has no anonymous surface.
GRANT USAGE ON SCHEMA platform, tenancy, identity, academic,
                       ops, ingestion, audit, metrics, migration_v1
      TO authenticated;
GRANT ALL   ON SCHEMA platform, tenancy, identity, academic,
                       ops, ingestion, audit, metrics, migration_v1
      TO service_role;

-- ---------------------------------------------------------------------
-- 3. Shared enums (LDM §24, physical §32).
--    Only truly cross-context enums live here; context-specific enums
--    (session state, role, arrangement status, ...) land in their own
--    milestones to avoid pre-empting design decisions.
-- ---------------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'lifecycle_status') THEN
    CREATE TYPE platform.lifecycle_status AS ENUM ('active','deprecated','retired');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'soft_delete_status') THEN
    CREATE TYPE platform.soft_delete_status AS ENUM ('active','inactive','archived');
  END IF;
END $$;

COMMENT ON TYPE platform.lifecycle_status   IS 'Catalog governance state (LDM §24). active=in use; deprecated=readable, no new writes; retired=frozen.';
COMMENT ON TYPE platform.soft_delete_status IS 'Entity lifecycle for logically-deleted rows (LDM §21).';

-- ---------------------------------------------------------------------
-- 4. Shared utility functions.
--    All SECURITY INVOKER (default). Explicit search_path per §32.
-- ---------------------------------------------------------------------

-- 4.1 set_updated_at — trigger fn used by every mutable table.
CREATE OR REPLACE FUNCTION platform.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION platform.set_updated_at() IS
  'Trigger function: maintains updated_at = now() on BEFORE UPDATE.';

-- 4.2 tg_prevent_update — enforces logical immutability (LDM §21, §22).
CREATE OR REPLACE FUNCTION platform.tg_prevent_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Row is immutable and cannot be updated (table=%.%, id=%)',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, COALESCE(OLD.id::text, '<no id>')
    USING ERRCODE = 'restrict_violation';
END;
$$;
COMMENT ON FUNCTION platform.tg_prevent_update() IS
  'Trigger function: blocks UPDATE on rows that must remain immutable (archived sessions, audit events, break-glass log).';

-- 4.3 tg_prevent_delete — same, for DELETE.
CREATE OR REPLACE FUNCTION platform.tg_prevent_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Row is immutable and cannot be deleted (table=%.%, id=%)',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, COALESCE(OLD.id::text, '<no id>')
    USING ERRCODE = 'restrict_violation';
END;
$$;
COMMENT ON FUNCTION platform.tg_prevent_delete() IS
  'Trigger function: blocks DELETE on rows that must remain immutable.';

-- 4.4 current_utc — deterministic wrapper. STABLE so it may appear in
-- views and expressions (never in indexes, per §32 #4).
CREATE OR REPLACE FUNCTION platform.current_utc()
RETURNS timestamptz
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT now() AT TIME ZONE 'UTC';
$$;
COMMENT ON FUNCTION platform.current_utc() IS
  'Deterministic UTC now() wrapper. STABLE. Never use in index expressions.';

-- Function grants: EXECUTE for signed-in users; revoke PUBLIC per §32 #5.
REVOKE ALL ON FUNCTION platform.set_updated_at()      FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.tg_prevent_update()   FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.tg_prevent_delete()   FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.current_utc()         FROM PUBLIC;

GRANT EXECUTE ON FUNCTION platform.current_utc()      TO authenticated, service_role;
-- Trigger functions are only invoked by triggers; grant to service_role only.
GRANT EXECUTE ON FUNCTION platform.set_updated_at()    TO service_role;
GRANT EXECUTE ON FUNCTION platform.tg_prevent_update() TO service_role;
GRANT EXECUTE ON FUNCTION platform.tg_prevent_delete() TO service_role;

-- ---------------------------------------------------------------------
-- 5. Migration ledger (physical §29 #4, §31).
--    Records every migration applied, for audit + PITR replay.
--    Backend-only: administrators have no reason to read this from the app.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform.schema_migration_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  checksum     text NOT NULL,
  sql_text     text NOT NULL,
  applied_at   timestamptz NOT NULL DEFAULT now(),
  applied_by   text NOT NULL DEFAULT current_user,
  notes        text
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_schema_migration_log_name_checksum
  ON platform.schema_migration_log (name, checksum);

COMMENT ON TABLE platform.schema_migration_log IS
  'Append-only ledger of every schema migration. Used for PITR replay determinism (physical §31) and evolution auditing (§29).';
COMMENT ON COLUMN platform.schema_migration_log.checksum IS
  'Hash of sql_text at apply time. Re-runs with a different checksum indicate the migration file was edited after merge (forbidden by §29 #4).';

-- Grants: backend only. No authenticated access.
GRANT SELECT, INSERT ON platform.schema_migration_log TO service_role;
GRANT ALL            ON platform.schema_migration_log TO service_role;

ALTER TABLE platform.schema_migration_log ENABLE ROW LEVEL SECURITY;
-- Default-deny posture: no policies = no access from PostgREST for
-- authenticated. service_role bypasses RLS. This is the intended posture.

-- Immutability: the ledger is append-only.
DROP TRIGGER IF EXISTS trg_schema_migration_log_no_update ON platform.schema_migration_log;
CREATE TRIGGER trg_schema_migration_log_no_update
  BEFORE UPDATE ON platform.schema_migration_log
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_update();

DROP TRIGGER IF EXISTS trg_schema_migration_log_no_delete ON platform.schema_migration_log;
CREATE TRIGGER trg_schema_migration_log_no_delete
  BEFORE DELETE ON platform.schema_migration_log
  FOR EACH ROW EXECUTE FUNCTION platform.tg_prevent_delete();

-- Record this migration in its own ledger (self-registration).
INSERT INTO platform.schema_migration_log (name, checksum, sql_text, notes)
VALUES (
  'M1_substrate',
  encode(digest('M1_substrate:v1', 'sha256'), 'hex'),
  'See docs/v2/PHASE-4-IMPLEMENTATION-PLAN.md §4 — Milestone 1',
  'Extensions, schemas, shared enums, shared utilities, migration ledger.'
)
ON CONFLICT (name, checksum) DO NOTHING;

-- ---------------------------------------------------------------------
-- 6. Structural verification. Fails the migration if anything is missing.
--    Per physical §32 #11 and Phase 4 plan §7.
-- ---------------------------------------------------------------------
DO $verify$
DECLARE
  missing text := '';
  ext     text;
  sch     text;
  enm     text;
  fn      text;
BEGIN
  -- 6.1 extensions
  FOREACH ext IN ARRAY ARRAY['pgcrypto','ltree','pg_trgm','btree_gist'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = ext) THEN
      missing := missing || format('extension %s; ', ext);
    END IF;
  END LOOP;

  -- 6.2 schemas
  FOREACH sch IN ARRAY ARRAY['platform','tenancy','identity','academic',
                             'ops','ingestion','audit','metrics','migration_v1'] LOOP
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = sch) THEN
      missing := missing || format('schema %s; ', sch);
    END IF;
  END LOOP;

  -- 6.3 enums
  FOREACH enm IN ARRAY ARRAY['lifecycle_status','soft_delete_status'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'platform' AND t.typname = enm
    ) THEN
      missing := missing || format('enum platform.%s; ', enm);
    END IF;
  END LOOP;

  -- 6.4 utility functions
  FOREACH fn IN ARRAY ARRAY['set_updated_at','tg_prevent_update',
                            'tg_prevent_delete','current_utc'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'platform' AND p.proname = fn
    ) THEN
      missing := missing || format('function platform.%s; ', fn);
    END IF;
  END LOOP;

  -- 6.5 migration ledger
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'platform' AND table_name = 'schema_migration_log'
  ) THEN
    missing := missing || 'table platform.schema_migration_log; ';
  END IF;

  -- 6.6 RLS enabled on the ledger
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'platform' AND c.relname = 'schema_migration_log'
      AND c.relrowsecurity = true
  ) THEN
    missing := missing || 'RLS on platform.schema_migration_log; ';
  END IF;

  IF missing <> '' THEN
    RAISE EXCEPTION 'M1 Substrate verification FAILED. Missing: %', missing;
  END IF;

  RAISE NOTICE 'M1 Substrate verification OK.';
END
$verify$;
