
BEGIN;

CREATE TABLE IF NOT EXISTS platform.role_mode_grants (
  role_key text NOT NULL REFERENCES identity.roles(key) ON UPDATE CASCADE,
  mode     text NOT NULL CHECK (mode IN ('read','write','delete','review')),
  PRIMARY KEY (role_key, mode)
);
GRANT SELECT ON platform.role_mode_grants TO authenticated;
GRANT ALL    ON platform.role_mode_grants TO service_role;
ALTER TABLE platform.role_mode_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.role_mode_grants FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_role_mode_grants_read ON platform.role_mode_grants;
CREATE POLICY p_role_mode_grants_read ON platform.role_mode_grants FOR SELECT TO authenticated USING (true);

INSERT INTO platform.role_mode_grants(role_key, mode) VALUES
  ('platform_operator','read'),('platform_operator','write'),('platform_operator','delete'),('platform_operator','review'),
  ('tenant_admin','read'),('tenant_admin','write'),('tenant_admin','delete'),('tenant_admin','review'),
  ('orgunit_admin','read'),('orgunit_admin','write'),('orgunit_admin','delete'),('orgunit_admin','review'),
  ('reviewer','read'),('reviewer','review'),
  ('teacher','read'),
  ('read_only','read')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION platform.resolve_person(_uid uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = platform, public
AS $$
  SELECT person_id FROM identity.identities
   WHERE auth_user_id = _uid AND status = 'active' ORDER BY created_at LIMIT 1
$$;
REVOKE ALL ON FUNCTION platform.resolve_person(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.resolve_person(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION platform.is_platform_operator(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = platform, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM identity.person_roles pr
     JOIN identity.identities i ON i.person_id = pr.person_id
    WHERE i.auth_user_id = _uid AND i.status = 'active'
      AND pr.role_key = 'platform_operator' AND pr.status = 'active'
      AND pr.valid_from <= current_date
      AND (pr.valid_to IS NULL OR pr.valid_to >= current_date)
  )
$$;
REVOKE ALL ON FUNCTION platform.is_platform_operator(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.is_platform_operator(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION platform.has_orgunit_access(_uid uuid, _tenant uuid, _orgunit uuid, _mode text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = platform, public
AS $$
  SELECT _uid IS NOT NULL AND _tenant IS NOT NULL AND _orgunit IS NOT NULL
    AND EXISTS (
      SELECT 1
        FROM identity.identities i
        JOIN identity.person_roles pr ON pr.person_id = i.person_id
        JOIN platform.role_mode_grants g ON g.role_key = pr.role_key AND g.mode = _mode
        JOIN tenancy.orgunits ou_role   ON ou_role.id = pr.orgunit_id
        JOIN tenancy.orgunits ou_target ON ou_target.id = _orgunit
       WHERE i.auth_user_id = _uid AND i.status = 'active'
         AND pr.tenant_id = _tenant AND ou_role.tenant_id = _tenant AND ou_target.tenant_id = _tenant
         AND pr.status = 'active'
         AND pr.valid_from <= current_date
         AND (pr.valid_to IS NULL OR pr.valid_to >= current_date)
         AND ou_target.path <@ ou_role.path
    )
$$;
REVOKE ALL ON FUNCTION platform.has_orgunit_access(uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.has_orgunit_access(uuid,uuid,uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION platform.has_orgunit_role(_uid uuid, _tenant uuid, _orgunit uuid, _role_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = platform, public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM identity.identities i
      JOIN identity.person_roles pr ON pr.person_id = i.person_id
      JOIN tenancy.orgunits ou_role   ON ou_role.id = pr.orgunit_id
      JOIN tenancy.orgunits ou_target ON ou_target.id = _orgunit
     WHERE i.auth_user_id = _uid AND i.status = 'active'
       AND pr.tenant_id = _tenant AND ou_target.tenant_id = _tenant
       AND pr.role_key = _role_key AND pr.status = 'active'
       AND pr.valid_from <= current_date
       AND (pr.valid_to IS NULL OR pr.valid_to >= current_date)
       AND ou_target.path <@ ou_role.path
  )
$$;
REVOKE ALL ON FUNCTION platform.has_orgunit_role(uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.has_orgunit_role(uuid,uuid,uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION platform.has_tenant_membership(_uid uuid, _tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = platform, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM identity.identities i
      JOIN identity.person_roles pr ON pr.person_id = i.person_id
     WHERE i.auth_user_id = _uid AND i.status = 'active'
       AND pr.tenant_id = _tenant AND pr.status = 'active'
       AND pr.valid_from <= current_date
       AND (pr.valid_to IS NULL OR pr.valid_to >= current_date)
  )
$$;
REVOKE ALL ON FUNCTION platform.has_tenant_membership(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.has_tenant_membership(uuid,uuid) TO authenticated, service_role;

-- Tenancy
ALTER TABLE tenancy.tenants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_tenants_sel ON tenancy.tenants;
DROP POLICY IF EXISTS p_tenants_ins ON tenancy.tenants;
DROP POLICY IF EXISTS p_tenants_upd ON tenancy.tenants;
DROP POLICY IF EXISTS p_tenants_del ON tenancy.tenants;
CREATE POLICY p_tenants_sel ON tenancy.tenants FOR SELECT TO authenticated
  USING (platform.has_tenant_membership(auth.uid(), id) OR platform.is_platform_operator(auth.uid()));
CREATE POLICY p_tenants_ins ON tenancy.tenants FOR INSERT TO authenticated
  WITH CHECK (platform.is_platform_operator(auth.uid()));
CREATE POLICY p_tenants_upd ON tenancy.tenants FOR UPDATE TO authenticated
  USING (platform.is_platform_operator(auth.uid())) WITH CHECK (platform.is_platform_operator(auth.uid()));
CREATE POLICY p_tenants_del ON tenancy.tenants FOR DELETE TO authenticated
  USING (platform.is_platform_operator(auth.uid()));

ALTER TABLE tenancy.orgunit_types FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_orgunit_types_sel ON tenancy.orgunit_types;
DROP POLICY IF EXISTS p_orgunit_types_mut ON tenancy.orgunit_types;
CREATE POLICY p_orgunit_types_sel ON tenancy.orgunit_types FOR SELECT TO authenticated USING (true);
CREATE POLICY p_orgunit_types_mut ON tenancy.orgunit_types FOR ALL TO authenticated
  USING (platform.is_platform_operator(auth.uid())) WITH CHECK (platform.is_platform_operator(auth.uid()));

ALTER TABLE tenancy.orgunits FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_orgunits_sel ON tenancy.orgunits;
DROP POLICY IF EXISTS p_orgunits_ins ON tenancy.orgunits;
DROP POLICY IF EXISTS p_orgunits_upd ON tenancy.orgunits;
DROP POLICY IF EXISTS p_orgunits_del ON tenancy.orgunits;
CREATE POLICY p_orgunits_sel ON tenancy.orgunits FOR SELECT TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_tenant_membership(auth.uid(), tenant_id));
CREATE POLICY p_orgunits_ins ON tenancy.orgunits FOR INSERT TO authenticated
  WITH CHECK (platform.is_platform_operator(auth.uid())
      OR (parent_id IS NOT NULL AND platform.has_orgunit_access(auth.uid(), tenant_id, parent_id, 'write')));
CREATE POLICY p_orgunits_upd ON tenancy.orgunits FOR UPDATE TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, id, 'write'))
  WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, id, 'write'));
CREATE POLICY p_orgunits_del ON tenancy.orgunits FOR DELETE TO authenticated
  USING (platform.is_platform_operator(auth.uid()));

-- Identity
DROP POLICY IF EXISTS p_roles_sel ON identity.roles;
DROP POLICY IF EXISTS p_roles_mut ON identity.roles;
CREATE POLICY p_roles_sel ON identity.roles FOR SELECT TO authenticated USING (true);
CREATE POLICY p_roles_mut ON identity.roles FOR ALL TO authenticated
  USING (platform.is_platform_operator(auth.uid())) WITH CHECK (platform.is_platform_operator(auth.uid()));

DROP POLICY IF EXISTS p_persons_sel ON identity.persons;
DROP POLICY IF EXISTS p_persons_ins ON identity.persons;
DROP POLICY IF EXISTS p_persons_upd ON identity.persons;
DROP POLICY IF EXISTS p_persons_del ON identity.persons;
CREATE POLICY p_persons_sel ON identity.persons FOR SELECT TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'));
CREATE POLICY p_persons_ins ON identity.persons FOR INSERT TO authenticated
  WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'));
CREATE POLICY p_persons_upd ON identity.persons FOR UPDATE TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'))
  WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'));
CREATE POLICY p_persons_del ON identity.persons FOR DELETE TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'delete'));

DROP POLICY IF EXISTS p_identities_own   ON identity.identities;
DROP POLICY IF EXISTS p_identities_admin ON identity.identities;
DROP POLICY IF EXISTS p_identities_mut   ON identity.identities;
CREATE POLICY p_identities_own ON identity.identities FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid());
CREATE POLICY p_identities_admin ON identity.identities FOR SELECT TO authenticated
  USING (platform.is_platform_operator(auth.uid())
      OR EXISTS (SELECT 1 FROM identity.persons p
                  WHERE p.id = identity.identities.person_id
                    AND platform.has_orgunit_role(auth.uid(), p.tenant_id, p.orgunit_id, 'tenant_admin')));
CREATE POLICY p_identities_mut ON identity.identities FOR ALL TO authenticated
  USING (platform.is_platform_operator(auth.uid())) WITH CHECK (platform.is_platform_operator(auth.uid()));

DROP POLICY IF EXISTS p_person_roles_sel ON identity.person_roles;
DROP POLICY IF EXISTS p_person_roles_ins ON identity.person_roles;
DROP POLICY IF EXISTS p_person_roles_upd ON identity.person_roles;
DROP POLICY IF EXISTS p_person_roles_del ON identity.person_roles;
CREATE POLICY p_person_roles_sel ON identity.person_roles FOR SELECT TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'));
CREATE POLICY p_person_roles_ins ON identity.person_roles FOR INSERT TO authenticated
  WITH CHECK (platform.is_platform_operator(auth.uid())
      OR platform.has_orgunit_role(auth.uid(), tenant_id, orgunit_id, 'tenant_admin')
      OR platform.has_orgunit_role(auth.uid(), tenant_id, orgunit_id, 'orgunit_admin'));
CREATE POLICY p_person_roles_upd ON identity.person_roles FOR UPDATE TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_role(auth.uid(), tenant_id, orgunit_id, 'tenant_admin'))
  WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_role(auth.uid(), tenant_id, orgunit_id, 'tenant_admin'));
CREATE POLICY p_person_roles_del ON identity.person_roles FOR DELETE TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_role(auth.uid(), tenant_id, orgunit_id, 'tenant_admin'));

-- Academic sessions
DROP POLICY IF EXISTS p_academic_sessions_sel ON academic.sessions;
DROP POLICY IF EXISTS p_academic_sessions_ins ON academic.sessions;
DROP POLICY IF EXISTS p_academic_sessions_upd ON academic.sessions;
DROP POLICY IF EXISTS p_academic_sessions_del ON academic.sessions;
CREATE POLICY p_academic_sessions_sel ON academic.sessions FOR SELECT TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'));
CREATE POLICY p_academic_sessions_ins ON academic.sessions FOR INSERT TO authenticated
  WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'));
CREATE POLICY p_academic_sessions_upd ON academic.sessions FOR UPDATE TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'))
  WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'));
CREATE POLICY p_academic_sessions_del ON academic.sessions FOR DELETE TO authenticated
  USING (platform.is_platform_operator(auth.uid()));

DO $$
DECLARE t text;
  tbls text[] := ARRAY['academic.subjects','academic.rooms','academic.sections','academic.timetables','academic.timetable_slots'];
BEGIN
  FOREACH t IN ARRAY tbls LOOP
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_sel ON %2$s', replace(t,'.','_'), t);
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_ins ON %2$s', replace(t,'.','_'), t);
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_upd ON %2$s', replace(t,'.','_'), t);
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_del ON %2$s', replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_sel ON %2$s FOR SELECT TO authenticated USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'))$f$, replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_ins ON %2$s FOR INSERT TO authenticated WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'))$f$, replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_upd ON %2$s FOR UPDATE TO authenticated USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write')) WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'))$f$, replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_del ON %2$s FOR DELETE TO authenticated USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'delete'))$f$, replace(t,'.','_'), t);
  END LOOP;
END $$;

-- Version tables (no orgunit_id): tenant-scoped
DROP POLICY IF EXISTS p_academic_subject_versions_sel ON academic.subject_versions;
DROP POLICY IF EXISTS p_academic_subject_versions_ins ON academic.subject_versions;
CREATE POLICY p_academic_subject_versions_sel ON academic.subject_versions FOR SELECT TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_tenant_membership(auth.uid(), tenant_id));
CREATE POLICY p_academic_subject_versions_ins ON academic.subject_versions FOR INSERT TO authenticated
  WITH CHECK (platform.is_platform_operator(auth.uid())
      OR EXISTS (SELECT 1 FROM academic.subjects s WHERE s.id = subject_id
                 AND platform.has_orgunit_access(auth.uid(), s.tenant_id, s.orgunit_id, 'write')));

DROP POLICY IF EXISTS p_academic_room_versions_sel ON academic.room_versions;
DROP POLICY IF EXISTS p_academic_room_versions_ins ON academic.room_versions;
CREATE POLICY p_academic_room_versions_sel ON academic.room_versions FOR SELECT TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_tenant_membership(auth.uid(), tenant_id));
CREATE POLICY p_academic_room_versions_ins ON academic.room_versions FOR INSERT TO authenticated
  WITH CHECK (platform.is_platform_operator(auth.uid())
      OR EXISTS (SELECT 1 FROM academic.rooms r WHERE r.id = room_id
                 AND platform.has_orgunit_access(auth.uid(), r.tenant_id, r.orgunit_id, 'write')));

DROP POLICY IF EXISTS p_academic_section_versions_sel ON academic.section_versions;
DROP POLICY IF EXISTS p_academic_section_versions_ins ON academic.section_versions;
CREATE POLICY p_academic_section_versions_sel ON academic.section_versions FOR SELECT TO authenticated
  USING (platform.is_platform_operator(auth.uid()) OR platform.has_tenant_membership(auth.uid(), tenant_id));
CREATE POLICY p_academic_section_versions_ins ON academic.section_versions FOR INSERT TO authenticated
  WITH CHECK (platform.is_platform_operator(auth.uid())
      OR EXISTS (SELECT 1 FROM academic.sections s WHERE s.id = section_id
                 AND platform.has_orgunit_access(auth.uid(), s.tenant_id, s.orgunit_id, 'write')));

-- Ops
DO $$
DECLARE t text;
  tbls text[] := ARRAY['ops.arrangements','ops.arrangement_runs','ops.arrangement_drafts','ops.weekly_sub_ledger','ops.weekly_sub_count'];
BEGIN
  FOREACH t IN ARRAY tbls LOOP
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_sel ON %2$s', replace(t,'.','_'), t);
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_ins ON %2$s', replace(t,'.','_'), t);
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_upd ON %2$s', replace(t,'.','_'), t);
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_del ON %2$s', replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_sel ON %2$s FOR SELECT TO authenticated USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'))$f$, replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_ins ON %2$s FOR INSERT TO authenticated WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'))$f$, replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_upd ON %2$s FOR UPDATE TO authenticated USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write')) WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write'))$f$, replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_del ON %2$s FOR DELETE TO authenticated USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'delete'))$f$, replace(t,'.','_'), t);
  END LOOP;
END $$;

-- Ingestion
DROP POLICY IF EXISTS p_ing_ssv_sel ON ingestion.supported_schema_versions;
DROP POLICY IF EXISTS p_ing_ssv_mut ON ingestion.supported_schema_versions;
CREATE POLICY p_ing_ssv_sel ON ingestion.supported_schema_versions FOR SELECT TO authenticated USING (true);
CREATE POLICY p_ing_ssv_mut ON ingestion.supported_schema_versions FOR ALL TO authenticated
  USING (platform.is_platform_operator(auth.uid())) WITH CHECK (platform.is_platform_operator(auth.uid()));

DROP POLICY IF EXISTS p_ing_rrc_sel ON ingestion.review_reason_codes;
DROP POLICY IF EXISTS p_ing_rrc_mut ON ingestion.review_reason_codes;
CREATE POLICY p_ing_rrc_sel ON ingestion.review_reason_codes FOR SELECT TO authenticated USING (true);
CREATE POLICY p_ing_rrc_mut ON ingestion.review_reason_codes FOR ALL TO authenticated
  USING (platform.is_platform_operator(auth.uid())) WITH CHECK (platform.is_platform_operator(auth.uid()));

DO $$
DECLARE t text;
  tbls text[] := ARRAY['ingestion.batches','ingestion.candidates','ingestion.validation_findings','ingestion.review_actions'];
BEGIN
  FOREACH t IN ARRAY tbls LOOP
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_sel ON %2$s', replace(t,'.','_'), t);
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_ins ON %2$s', replace(t,'.','_'), t);
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_upd ON %2$s', replace(t,'.','_'), t);
    EXECUTE format('DROP POLICY IF EXISTS p_%1$s_del ON %2$s', replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_sel ON %2$s FOR SELECT TO authenticated USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read'))$f$, replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_ins ON %2$s FOR INSERT TO authenticated WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'review'))$f$, replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_upd ON %2$s FOR UPDATE TO authenticated USING (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'review')) WITH CHECK (platform.is_platform_operator(auth.uid()) OR platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'review'))$f$, replace(t,'.','_'), t);
    EXECUTE format($f$CREATE POLICY p_%1$s_del ON %2$s FOR DELETE TO authenticated USING (platform.is_platform_operator(auth.uid()))$f$, replace(t,'.','_'), t);
  END LOOP;
END $$;

INSERT INTO platform.schema_migration_log(name, checksum, sql_text, notes)
VALUES ('M9_rls_policies', md5('M9_rls_policies_v1'), '-- see migration file M9', 'RLS policies: resolver + role_mode_grants + policies on tenancy/identity/academic/ops/ingestion; audit/metrics remain default-deny.');

COMMIT;
