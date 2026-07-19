
BEGIN;

-- =====================================================================
-- 1. identity.persons
-- =====================================================================
CREATE TABLE identity.persons (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL REFERENCES tenancy.tenants(id)   ON DELETE RESTRICT,
  orgunit_id     uuid NOT NULL REFERENCES tenancy.orgunits(id)  ON DELETE RESTRICT,
  display_name   text NOT NULL,
  given_name     text,
  family_name    text,
  email          text,
  phone          text,
  status         text NOT NULL DEFAULT 'active',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_persons_status CHECK (status IN ('active','inactive')),
  CONSTRAINT ck_persons_display_name_nonempty CHECK (length(btrim(display_name)) > 0),
  CONSTRAINT ck_persons_email_shape CHECK (email IS NULL OR position('@' in email) > 1)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON identity.persons TO authenticated;
GRANT ALL ON identity.persons TO service_role;

ALTER TABLE identity.persons ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.persons FORCE  ROW LEVEL SECURITY;

CREATE INDEX ix_persons_tenant_orgunit ON identity.persons (tenant_id, orgunit_id);
CREATE INDEX ix_persons_tenant_status  ON identity.persons (tenant_id, status);
CREATE INDEX ix_persons_email_lower    ON identity.persons (tenant_id, lower(email))
  WHERE email IS NOT NULL;

CREATE TRIGGER trg_persons_updated_at
  BEFORE UPDATE ON identity.persons
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

CREATE OR REPLACE FUNCTION identity.tg_persons_tenancy_consistency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = identity, tenancy, public
AS $$
DECLARE v_ou_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_ou_tenant FROM tenancy.orgunits WHERE id = NEW.orgunit_id;
  IF v_ou_tenant IS NULL THEN
    RAISE EXCEPTION 'identity.persons.orgunit_id % not found', NEW.orgunit_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF v_ou_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'identity.persons tenancy mismatch: person.tenant_id=% orgunit.tenant_id=%',
      NEW.tenant_id, v_ou_tenant USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.tenant_id <> NEW.tenant_id THEN
    RAISE EXCEPTION 'identity.persons.tenant_id is immutable' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_persons_tenancy_consistency
  BEFORE INSERT OR UPDATE ON identity.persons
  FOR EACH ROW EXECUTE FUNCTION identity.tg_persons_tenancy_consistency();

-- =====================================================================
-- 2. identity.roles  (governed catalog)
-- =====================================================================
CREATE TABLE identity.roles (
  key            text PRIMARY KEY,
  display_name   text NOT NULL,
  scope          text NOT NULL,
  lifecycle      text NOT NULL DEFAULT 'active',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_roles_key_shape CHECK (key ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_roles_scope     CHECK (scope IN ('platform','tenant','orgunit')),
  CONSTRAINT ck_roles_lifecycle CHECK (lifecycle IN ('active','deprecated','retired'))
);

GRANT SELECT ON identity.roles TO authenticated;
GRANT ALL    ON identity.roles TO service_role;

ALTER TABLE identity.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.roles FORCE  ROW LEVEL SECURITY;

CREATE INDEX ix_roles_scope_lifecycle ON identity.roles (scope, lifecycle);

CREATE TRIGGER trg_roles_updated_at
  BEFORE UPDATE ON identity.roles
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

INSERT INTO identity.roles (key, display_name, scope) VALUES
  ('platform_operator', 'Platform Operator',      'platform'),
  ('tenant_admin',      'Tenant Administrator',   'tenant'),
  ('orgunit_admin',     'OrgUnit Administrator',  'orgunit'),
  ('teacher',           'Teacher',                'orgunit'),
  ('reviewer',          'Ingestion Reviewer',     'orgunit'),
  ('read_only',         'Read Only',              'orgunit')
ON CONFLICT (key) DO NOTHING;

-- =====================================================================
-- 3. identity.identities  (ADR-011 provider-independent auth linkage)
-- =====================================================================
CREATE TABLE identity.identities (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenancy.tenants(id)  ON DELETE RESTRICT,
  person_id         uuid NOT NULL REFERENCES identity.persons(id) ON DELETE RESTRICT,
  provider          text NOT NULL,
  provider_subject  text,
  auth_user_id      uuid,
  status            text NOT NULL DEFAULT 'active',
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_identities_provider_nonempty CHECK (length(btrim(provider)) > 0),
  CONSTRAINT ck_identities_status CHECK (status IN ('active','inactive','revoked'))
);

GRANT SELECT, INSERT, UPDATE, DELETE ON identity.identities TO authenticated;
GRANT ALL ON identity.identities TO service_role;

ALTER TABLE identity.identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.identities FORCE  ROW LEVEL SECURITY;

CREATE UNIQUE INDEX ux_identities_auth_user_id
  ON identity.identities (auth_user_id) WHERE auth_user_id IS NOT NULL;
CREATE UNIQUE INDEX ux_identities_provider_subject
  ON identity.identities (tenant_id, provider, provider_subject)
  WHERE provider_subject IS NOT NULL;
CREATE INDEX ix_identities_person        ON identity.identities (person_id);
CREATE INDEX ix_identities_tenant_status ON identity.identities (tenant_id, status);

CREATE TRIGGER trg_identities_updated_at
  BEFORE UPDATE ON identity.identities
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

CREATE OR REPLACE FUNCTION identity.tg_identities_tenancy_consistency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = identity, public
AS $$
DECLARE v_person_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_person_tenant FROM identity.persons WHERE id = NEW.person_id;
  IF v_person_tenant IS NULL THEN
    RAISE EXCEPTION 'identity.identities.person_id % not found', NEW.person_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF v_person_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'identity.identities tenancy mismatch: identity.tenant_id=% person.tenant_id=%',
      NEW.tenant_id, v_person_tenant USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.tenant_id <> NEW.tenant_id THEN
      RAISE EXCEPTION 'identity.identities.tenant_id is immutable' USING ERRCODE='check_violation';
    END IF;
    IF OLD.person_id <> NEW.person_id THEN
      RAISE EXCEPTION 'identity.identities.person_id is immutable' USING ERRCODE='check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_identities_tenancy_consistency
  BEFORE INSERT OR UPDATE ON identity.identities
  FOR EACH ROW EXECUTE FUNCTION identity.tg_identities_tenancy_consistency();

-- =====================================================================
-- 4. identity.person_roles  (effective-dated)
-- =====================================================================
CREATE TABLE identity.person_roles (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL REFERENCES tenancy.tenants(id)  ON DELETE RESTRICT,
  orgunit_id     uuid NOT NULL REFERENCES tenancy.orgunits(id) ON DELETE RESTRICT,
  person_id      uuid NOT NULL REFERENCES identity.persons(id) ON DELETE RESTRICT,
  role_key       text NOT NULL REFERENCES identity.roles(key)  ON DELETE RESTRICT,
  session_id     uuid NULL,  -- FK to academic.sessions added in M4
  valid_from     date NOT NULL,
  valid_to       date,
  status         text NOT NULL DEFAULT 'active',
  granted_by     uuid REFERENCES identity.persons(id) ON DELETE RESTRICT,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_person_roles_status CHECK (status IN ('active','inactive','revoked')),
  CONSTRAINT ck_person_roles_valid_range CHECK (valid_to IS NULL OR valid_to > valid_from)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON identity.person_roles TO authenticated;
GRANT ALL ON identity.person_roles TO service_role;

ALTER TABLE identity.person_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.person_roles FORCE  ROW LEVEL SECURITY;

CREATE INDEX ix_person_roles_person_active
  ON identity.person_roles (person_id) WHERE status = 'active';
CREATE INDEX ix_person_roles_lookup
  ON identity.person_roles (tenant_id, orgunit_id, role_key, status);
CREATE INDEX ix_person_roles_session
  ON identity.person_roles (session_id) WHERE session_id IS NOT NULL;

CREATE UNIQUE INDEX ux_person_roles_active_assignment
  ON identity.person_roles (
    person_id, orgunit_id, role_key,
    COALESCE(session_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE status = 'active' AND valid_to IS NULL;

CREATE TRIGGER trg_person_roles_updated_at
  BEFORE UPDATE ON identity.person_roles
  FOR EACH ROW EXECUTE FUNCTION platform.set_updated_at();

CREATE OR REPLACE FUNCTION identity.tg_person_roles_tenancy_consistency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = identity, tenancy, public
AS $$
DECLARE v_ou_tenant uuid; v_person_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_ou_tenant     FROM tenancy.orgunits WHERE id = NEW.orgunit_id;
  SELECT tenant_id INTO v_person_tenant FROM identity.persons WHERE id = NEW.person_id;
  IF v_ou_tenant IS NULL THEN
    RAISE EXCEPTION 'identity.person_roles.orgunit_id % not found', NEW.orgunit_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF v_person_tenant IS NULL THEN
    RAISE EXCEPTION 'identity.person_roles.person_id % not found', NEW.person_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF NEW.tenant_id <> v_ou_tenant OR NEW.tenant_id <> v_person_tenant THEN
    RAISE EXCEPTION 'identity.person_roles tenancy mismatch: assignment=% person=% orgunit=%',
      NEW.tenant_id, v_person_tenant, v_ou_tenant USING ERRCODE='check_violation';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.tenant_id <> NEW.tenant_id THEN
      RAISE EXCEPTION 'identity.person_roles.tenant_id is immutable' USING ERRCODE='check_violation';
    END IF;
    IF OLD.person_id <> NEW.person_id THEN
      RAISE EXCEPTION 'identity.person_roles.person_id is immutable' USING ERRCODE='check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_person_roles_tenancy_consistency
  BEFORE INSERT OR UPDATE ON identity.person_roles
  FOR EACH ROW EXECUTE FUNCTION identity.tg_person_roles_tenancy_consistency();

-- =====================================================================
-- 5. Migration ledger
-- =====================================================================
INSERT INTO platform.schema_migration_log (name, checksum, sql_text, notes)
VALUES (
  'v2_040_identity',
  'm3-identity-v1',
  'CREATE identity.persons, identity.identities, identity.roles, identity.person_roles',
  'Milestone 3: Identity substrate (ADR-011). RLS default-deny pending M9.'
)
ON CONFLICT (name, checksum) DO NOTHING;

-- =====================================================================
-- VERIFICATION
-- =====================================================================
DO $verify$
DECLARE
  v_missing text; v_role_count int; v_trigger_count int; v_index_count int;
BEGIN
  FOREACH v_missing IN ARRAY ARRAY['persons','identities','roles','person_roles'] LOOP
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables
                   WHERE table_schema='identity' AND table_name=v_missing) THEN
      RAISE EXCEPTION 'M3 verify: missing table identity.%', v_missing;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname='identity' AND c.relkind='r'
      AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)
  ) THEN
    RAISE EXCEPTION 'M3 verify: RLS not enabled+forced on all identity tables';
  END IF;

  SELECT count(*) INTO v_role_count FROM identity.roles
   WHERE key IN ('platform_operator','tenant_admin','orgunit_admin','teacher','reviewer','read_only');
  IF v_role_count <> 6 THEN
    RAISE EXCEPTION 'M3 verify: role catalog seed incomplete (found %)', v_role_count;
  END IF;

  SELECT count(*) INTO v_trigger_count FROM pg_trigger t
   JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='identity' AND t.tgname IN (
     'trg_persons_tenancy_consistency',
     'trg_identities_tenancy_consistency',
     'trg_person_roles_tenancy_consistency');
  IF v_trigger_count <> 3 THEN
    RAISE EXCEPTION 'M3 verify: tenancy triggers missing (found %)', v_trigger_count;
  END IF;

  SELECT count(*) INTO v_trigger_count FROM pg_trigger t
   JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='identity' AND t.tgname LIKE 'trg_%_updated_at';
  IF v_trigger_count <> 4 THEN
    RAISE EXCEPTION 'M3 verify: updated_at triggers missing (found %)', v_trigger_count;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='identity'
                 AND indexname='ux_identities_auth_user_id') THEN
    RAISE EXCEPTION 'M3 verify: ux_identities_auth_user_id missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='identity'
                 AND indexname='ux_person_roles_active_assignment') THEN
    RAISE EXCEPTION 'M3 verify: ux_person_roles_active_assignment missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ck_person_roles_valid_range') THEN
    RAISE EXCEPTION 'M3 verify: ck_person_roles_valid_range missing';
  END IF;

  SELECT count(*) INTO v_index_count FROM pg_indexes WHERE schemaname='identity';
  IF v_index_count < 10 THEN
    RAISE EXCEPTION 'M3 verify: expected >= 10 identity indexes, found %', v_index_count;
  END IF;

  RAISE NOTICE 'M3 Identity verification OK';
END
$verify$;

COMMIT;
