
-- =====================================================================
-- Milestone 2 — Tenancy
-- Traceability: ADR-008 (flexible tree, no hard-coded encoding),
-- ADR-010 (shared-schema tenancy), ADR-012 (isolation contract clause 1),
-- LDM §5, §21, §23, §24; Physical §5.1, §28 (ltree), §30 (depth cap).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. tenancy.tenants
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenancy.tenants (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL,
  name        text NOT NULL,
  status      platform.soft_delete_status NOT NULL DEFAULT 'active',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_tenants_slug_shape
    CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$'),
  CONSTRAINT ck_tenants_name_nonempty
    CHECK (length(btrim(name)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_tenants_slug ON tenancy.tenants (slug);

COMMENT ON TABLE  tenancy.tenants        IS 'Top-level tenant. Every OrgUnit and every operational row ultimately belongs to exactly one tenant (ADR-010, ADR-012).';
COMMENT ON COLUMN tenancy.tenants.slug   IS 'Human-readable stable code (display / URL). Opaque to business logic (LDM §23) — id is the identifier.';
COMMENT ON COLUMN tenancy.tenants.status IS 'Logical lifecycle. Tenants are never physically deleted (LDM §21).';

GRANT SELECT, INSERT, UPDATE ON tenancy.tenants TO authenticated;  -- DML gated by RLS (M9)
GRANT ALL                    ON tenancy.tenants TO service_role;

ALTER TABLE tenancy.tenants ENABLE ROW LEVEL SECURITY;
-- Default-deny for authenticated until M9 (RLS milestone) installs real
-- policies. service_role bypasses RLS.

DROP TRIGGER IF EXISTS trg_tenants_set_updated_at ON tenancy.tenants;
CREATE TRIGGER trg_tenants_set_updated_at
  BEFORE UPDATE ON tenancy.tenants
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

-- ---------------------------------------------------------------------
-- 2. tenancy.orgunit_types  (governed catalog, LDM §24)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenancy.orgunit_types (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL,
  label       text NOT NULL,
  sort_order  integer NOT NULL DEFAULT 100,
  lifecycle   platform.lifecycle_status NOT NULL DEFAULT 'active',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_orgunit_types_code_shape
    CHECK (code ~ '^[a-z][a-z0-9_]{1,31}$'),
  CONSTRAINT ck_orgunit_types_label_nonempty
    CHECK (length(btrim(label)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_orgunit_types_code ON tenancy.orgunit_types (code);

COMMENT ON TABLE  tenancy.orgunit_types           IS 'Catalog of allowed OrgUnit kinds (ADR-008: shape is not hard-coded). Governed per LDM §24: entries deprecate/retire, never delete.';
COMMENT ON COLUMN tenancy.orgunit_types.code      IS 'Opaque machine code (national, regional, cluster, school, wing, section, ...).';
COMMENT ON COLUMN tenancy.orgunit_types.lifecycle IS 'active = usable for new OrgUnits; deprecated = read-only, no new refs; retired = frozen historical only.';

GRANT SELECT ON tenancy.orgunit_types TO authenticated;
GRANT ALL    ON tenancy.orgunit_types TO service_role;

ALTER TABLE tenancy.orgunit_types ENABLE ROW LEVEL SECURITY;
-- Catalog is intended to be readable by all signed-in users; the SELECT
-- policy lands in M9 alongside other policies for consistency.

DROP TRIGGER IF EXISTS trg_orgunit_types_set_updated_at ON tenancy.orgunit_types;
CREATE TRIGGER trg_orgunit_types_set_updated_at
  BEFORE UPDATE ON tenancy.orgunit_types
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

-- ---------------------------------------------------------------------
-- 3. tenancy.orgunits  (the tree, ltree path, depth cap 8)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenancy.orgunits (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES tenancy.tenants(id) ON DELETE RESTRICT,
  parent_id        uuid REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  orgunit_type_id  uuid NOT NULL REFERENCES tenancy.orgunit_types(id) ON DELETE RESTRICT,
  code             text NOT NULL,
  name             text NOT NULL,
  path             ltree NOT NULL,
  depth            integer NOT NULL,
  status           platform.soft_delete_status NOT NULL DEFAULT 'active',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_orgunits_code_shape
    CHECK (code ~ '^[a-z0-9][a-z0-9_-]{0,62}$'),
  CONSTRAINT ck_orgunits_name_nonempty
    CHECK (length(btrim(name)) > 0),
  CONSTRAINT ck_orgunits_depth_cap
    CHECK (depth BETWEEN 1 AND 8),
  CONSTRAINT ck_orgunits_root_parent
    CHECK ((parent_id IS NULL AND depth = 1) OR (parent_id IS NOT NULL AND depth > 1)),
  CONSTRAINT ck_orgunits_no_self_parent
    CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_orgunits_tenant_code
  ON tenancy.orgunits (tenant_id, code);

CREATE UNIQUE INDEX IF NOT EXISTS ux_orgunits_tenant_path
  ON tenancy.orgunits (tenant_id, path);

CREATE INDEX IF NOT EXISTS ix_orgunits_tenant       ON tenancy.orgunits (tenant_id);
CREATE INDEX IF NOT EXISTS ix_orgunits_parent       ON tenancy.orgunits (parent_id);
CREATE INDEX IF NOT EXISTS ix_orgunits_type         ON tenancy.orgunits (orgunit_type_id);
CREATE INDEX IF NOT EXISTS gist_orgunits_path       ON tenancy.orgunits USING GIST (path);

COMMENT ON TABLE  tenancy.orgunits            IS 'OrgUnit tree per tenant (ADR-008). Every operational row in v2 anchors here via orgunit_id (ADR-012 clause 1).';
COMMENT ON COLUMN tenancy.orgunits.path       IS 'ltree path from tenant root. Maintained by trigger — do not set from the application.';
COMMENT ON COLUMN tenancy.orgunits.depth      IS 'Materialized nlevel(path). Hard-capped at 8 (physical §30).';
COMMENT ON COLUMN tenancy.orgunits.code       IS 'Stable per-tenant code. Unique within its tenant. Opaque to business logic — id is the identifier (LDM §23).';
COMMENT ON COLUMN tenancy.orgunits.status     IS 'Logical lifecycle; historical references must stay resolvable (LDM §21).';

GRANT SELECT, INSERT, UPDATE ON tenancy.orgunits TO authenticated;  -- DML gated by RLS (M9)
GRANT ALL                    ON tenancy.orgunits TO service_role;

ALTER TABLE tenancy.orgunits ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_orgunits_set_updated_at ON tenancy.orgunits;
CREATE TRIGGER trg_orgunits_set_updated_at
  BEFORE UPDATE ON tenancy.orgunits
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

-- ---------------------------------------------------------------------
-- 4. Tenancy invariant + path maintenance trigger
--    (a) parent must belong to same tenant
--    (b) path is materialized from parent.path || code
--    (c) depth is materialized from nlevel(path)
--    (d) reject cycles by construction (parent must already exist and
--        cannot descend from self — enforced via path prefix check)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION tenancy.tg_orgunits_maintain()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, tenancy, public
AS $$
DECLARE
  parent_tenant uuid;
  parent_path   ltree;
  parent_status platform.soft_delete_status;
  code_label    text;
BEGIN
  -- Safe label for ltree: must match [A-Za-z0-9_]. Codes already
  -- constrained to a similar shape; convert '-' to '_' for path only.
  code_label := replace(NEW.code, '-', '_');

  IF NEW.parent_id IS NULL THEN
    NEW.path  := code_label::ltree;
    NEW.depth := 1;
  ELSE
    SELECT tenant_id, path, status
      INTO parent_tenant, parent_path, parent_status
      FROM tenancy.orgunits
     WHERE id = NEW.parent_id;

    IF parent_tenant IS NULL THEN
      RAISE EXCEPTION 'Parent OrgUnit % does not exist', NEW.parent_id
        USING ERRCODE = 'foreign_key_violation';
    END IF;

    IF parent_tenant <> NEW.tenant_id THEN
      RAISE EXCEPTION 'Parent OrgUnit % belongs to a different tenant', NEW.parent_id
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;

    IF parent_status <> 'active' THEN
      RAISE EXCEPTION 'Parent OrgUnit % is not active; cannot add children', NEW.parent_id
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;

    NEW.path  := parent_path || code_label::ltree;
    NEW.depth := nlevel(NEW.path);

    -- Cycle guard on UPDATE: new path must not be a descendant of old path.
    IF TG_OP = 'UPDATE' AND OLD.path IS NOT NULL AND NEW.path <@ OLD.path AND NEW.path <> OLD.path THEN
      RAISE EXCEPTION 'OrgUnit cannot be moved beneath itself (id=%, old=%, new=%)',
        NEW.id, OLD.path, NEW.path
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;

  IF NEW.depth > 8 THEN
    RAISE EXCEPTION 'OrgUnit tree depth cap exceeded (depth=%, cap=8; physical §30)', NEW.depth
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION tenancy.tg_orgunits_maintain() IS
  'Trigger fn: enforces same-tenant parent, materializes path/depth, guards cycles, enforces 8-level cap.';

REVOKE ALL ON FUNCTION tenancy.tg_orgunits_maintain() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tenancy.tg_orgunits_maintain() TO service_role;

DROP TRIGGER IF EXISTS trg_orgunits_maintain ON tenancy.orgunits;
CREATE TRIGGER trg_orgunits_maintain
  BEFORE INSERT OR UPDATE OF code, parent_id, tenant_id ON tenancy.orgunits
  FOR EACH ROW EXECUTE FUNCTION tenancy.tg_orgunits_maintain();

-- Descendant path fix-up on rename/move: propagate path change to subtree.
CREATE OR REPLACE FUNCTION tenancy.tg_orgunits_propagate_path()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, tenancy, public
AS $$
BEGIN
  IF NEW.path <> OLD.path THEN
    UPDATE tenancy.orgunits
       SET path  = NEW.path || subpath(path, nlevel(OLD.path)),
           depth = nlevel(NEW.path || subpath(path, nlevel(OLD.path)))
     WHERE tenant_id = NEW.tenant_id
       AND path <@ OLD.path
       AND id <> NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION tenancy.tg_orgunits_propagate_path() IS
  'Trigger fn: after an OrgUnit path change, rewrites descendant paths so the subtree stays consistent.';

REVOKE ALL ON FUNCTION tenancy.tg_orgunits_propagate_path() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tenancy.tg_orgunits_propagate_path() TO service_role;

DROP TRIGGER IF EXISTS trg_orgunits_propagate_path ON tenancy.orgunits;
CREATE TRIGGER trg_orgunits_propagate_path
  AFTER UPDATE OF path ON tenancy.orgunits
  FOR EACH ROW EXECUTE FUNCTION tenancy.tg_orgunits_propagate_path();

-- ---------------------------------------------------------------------
-- 5. Bootstrap seed for orgunit_types (ADR-008).
--    Seeding a governed catalog whose FK is required for M4+ to function.
--    Idempotent via ON CONFLICT.
-- ---------------------------------------------------------------------
INSERT INTO tenancy.orgunit_types (code, label, sort_order, lifecycle) VALUES
  ('national', 'National',  10, 'active'),
  ('regional', 'Regional',  20, 'active'),
  ('cluster',  'Cluster',   30, 'active'),
  ('school',   'School',    40, 'active'),
  ('wing',     'Wing',      50, 'active'),
  ('section',  'Section',   60, 'active')
ON CONFLICT (code) DO NOTHING;

-- ---------------------------------------------------------------------
-- 6. Migration ledger entry
-- ---------------------------------------------------------------------
INSERT INTO platform.schema_migration_log (name, checksum, sql_text, notes)
VALUES (
  'M2_tenancy',
  encode(digest('M2_tenancy:v1', 'sha256'), 'hex'),
  'See docs/v2/PHASE-4-IMPLEMENTATION-PLAN.md §4 — Milestone 2',
  'tenants, orgunit_types (seeded), orgunits (ltree, depth cap 8), consistency + path triggers, default-deny RLS.'
)
ON CONFLICT (name, checksum) DO NOTHING;

-- ---------------------------------------------------------------------
-- 7. Structural verification. Fails the migration on any regression.
-- ---------------------------------------------------------------------
DO $verify$
DECLARE
  missing text := '';
  tbl     text;
  idx     text;
  trg     record;
  seed_ct integer;
BEGIN
  -- 7.1 tables
  FOREACH tbl IN ARRAY ARRAY['tenants','orgunit_types','orgunits'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'tenancy' AND table_name = tbl
    ) THEN
      missing := missing || format('table tenancy.%s; ', tbl);
    END IF;
  END LOOP;

  -- 7.2 required indexes
  FOREACH idx IN ARRAY ARRAY[
    'ux_tenants_slug',
    'ux_orgunit_types_code',
    'ux_orgunits_tenant_code',
    'ux_orgunits_tenant_path',
    'ix_orgunits_tenant','ix_orgunits_parent','ix_orgunits_type',
    'gist_orgunits_path'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes
      WHERE schemaname = 'tenancy' AND indexname = idx
    ) THEN
      missing := missing || format('index %s; ', idx);
    END IF;
  END LOOP;

  -- 7.3 required triggers
  FOR trg IN
    SELECT unnest(ARRAY['trg_orgunits_maintain','trg_orgunits_propagate_path',
                        'trg_orgunits_set_updated_at','trg_orgunit_types_set_updated_at',
                        'trg_tenants_set_updated_at']) AS name
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'tenancy' AND t.tgname = trg.name AND NOT t.tgisinternal
    ) THEN
      missing := missing || format('trigger %s; ', trg.name);
    END IF;
  END LOOP;

  -- 7.4 RLS enabled on all three tables
  IF EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'tenancy'
      AND c.relname IN ('tenants','orgunit_types','orgunits')
      AND c.relkind = 'r'
      AND c.relrowsecurity = false
  ) THEN
    missing := missing || 'RLS not enabled on all tenancy tables; ';
  END IF;

  -- 7.5 catalog seed
  SELECT count(*) INTO seed_ct FROM tenancy.orgunit_types WHERE lifecycle = 'active';
  IF seed_ct < 6 THEN
    missing := missing || format('orgunit_types seed count %s < 6; ', seed_ct);
  END IF;

  IF missing <> '' THEN
    RAISE EXCEPTION 'M2 Tenancy verification FAILED. Missing: %', missing;
  END IF;

  RAISE NOTICE 'M2 Tenancy verification OK.';
END
$verify$;
