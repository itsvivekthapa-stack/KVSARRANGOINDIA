
-- M1: Context resolver — single security-definer function returning caller's canonical context.
-- Read-only; no writes. Callable by authenticated role only.

CREATE OR REPLACE FUNCTION platform.resolve_request_context(_auth_uid uuid)
RETURNS TABLE (
  person_id      uuid,
  tenant_id      uuid,
  session_id     uuid,
  orgunit_scope  text[],
  role_keys      text[],
  identity_status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, identity, academic, tenancy, public
AS $$
  WITH ident AS (
    SELECT i.person_id, i.tenant_id, i.status
    FROM identity.identities i
    WHERE i.auth_user_id = _auth_uid
      AND i.status = 'active'
    LIMIT 1
  ),
  active_roles AS (
    SELECT pr.role_key, pr.orgunit_id
    FROM identity.person_roles pr
    JOIN ident ON ident.person_id = pr.person_id
    WHERE pr.status = 'active'
      AND pr.valid_from <= CURRENT_DATE
      AND (pr.valid_to IS NULL OR pr.valid_to >= CURRENT_DATE)
  ),
  scope AS (
    SELECT array_agg(DISTINCT ou.path::text) AS paths
    FROM active_roles ar
    JOIN tenancy.orgunits ou ON ou.id = ar.orgunit_id
  ),
  role_list AS (
    SELECT array_agg(DISTINCT role_key) AS keys FROM active_roles
  ),
  active_session AS (
    SELECT s.id
    FROM academic.sessions s
    JOIN ident ON ident.tenant_id = s.tenant_id
    WHERE s.state = 'active'
    ORDER BY s.activated_at DESC NULLS LAST
    LIMIT 1
  )
  SELECT
    ident.person_id,
    ident.tenant_id,
    (SELECT id FROM active_session),
    COALESCE((SELECT paths FROM scope), ARRAY[]::text[]),
    COALESCE((SELECT keys  FROM role_list), ARRAY[]::text[]),
    ident.status
  FROM ident;
$$;

REVOKE ALL ON FUNCTION platform.resolve_request_context(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.resolve_request_context(uuid) TO authenticated, service_role;

COMMENT ON FUNCTION platform.resolve_request_context(uuid) IS
'M1 — Context & Auth Middleware. Single authoritative resolver returning canonical caller context (person, tenant, active session, orgunit path scope, roles). Read-only, security-definer, tenant-pinned via identity row.';
