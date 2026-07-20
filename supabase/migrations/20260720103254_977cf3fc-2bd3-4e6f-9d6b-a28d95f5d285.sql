
DO $$
DECLARE
  v_tenant uuid;
  v_school_type uuid;
  v_orgunit uuid;
  v_session uuid;
  v_person uuid;
  v_auth uuid;
  r RECORD;
BEGIN
  -- Tenant
  INSERT INTO tenancy.tenants (name, slug) VALUES ('KVS Pilot', 'kvs-pilot')
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO v_tenant;

  SELECT id INTO v_school_type FROM tenancy.orgunit_types WHERE code='school';

  -- Root orgunit (school)
  INSERT INTO tenancy.orgunits (tenant_id, orgunit_type_id, parent_id, code, name, path, depth)
  VALUES (v_tenant, v_school_type, NULL, 'kvs-pilot-school', 'KVS Pilot School', 'kvs_pilot_school'::ltree, 0)
  ON CONFLICT DO NOTHING;

  SELECT id INTO v_orgunit FROM tenancy.orgunits WHERE tenant_id=v_tenant AND code='kvs-pilot-school';

  -- Active session
  INSERT INTO academic.sessions (tenant_id, orgunit_id, code, state, starts_on, ends_on, activated_at)
  VALUES (v_tenant, v_orgunit, '2026-27', 'active', DATE '2026-04-01', DATE '2027-03-31', now())
  ON CONFLICT DO NOTHING;
  SELECT id INTO v_session FROM academic.sessions WHERE tenant_id=v_tenant AND code='2026-27';

  -- Provision pilot users
  FOR r IN
    SELECT * FROM (VALUES
      ('itsvivekthapa@gmail.com', 'Vivek Thapa', 'tenant_admin'),
      ('backedtesting@gmail.com', 'Backed Tester', 'tenant_admin'),
      ('nikunjkumar9546@gmail.com', 'Nikunj Kumar', 'tenant_admin')
    ) AS x(email, display_name, role_key)
  LOOP
    SELECT id INTO v_auth FROM auth.users WHERE lower(email)=lower(r.email) LIMIT 1;
    IF v_auth IS NULL THEN CONTINUE; END IF;

    -- Person (upsert by email within tenant)
    SELECT id INTO v_person FROM identity.persons WHERE tenant_id=v_tenant AND lower(email)=lower(r.email) LIMIT 1;
    IF v_person IS NULL THEN
      INSERT INTO identity.persons (tenant_id, orgunit_id, display_name, email)
      VALUES (v_tenant, v_orgunit, r.display_name, r.email)
      RETURNING id INTO v_person;
    END IF;

    -- Identity link
    INSERT INTO identity.identities (tenant_id, person_id, provider, provider_subject, auth_user_id, status)
    VALUES (v_tenant, v_person, 'supabase', v_auth::text, v_auth, 'active')
    ON CONFLICT DO NOTHING;

    -- Role
    INSERT INTO identity.person_roles (tenant_id, orgunit_id, person_id, role_key, valid_from, status)
    VALUES (v_tenant, v_orgunit, v_person, r.role_key, CURRENT_DATE, 'active')
    ON CONFLICT DO NOTHING;
  END LOOP;
END $$;
