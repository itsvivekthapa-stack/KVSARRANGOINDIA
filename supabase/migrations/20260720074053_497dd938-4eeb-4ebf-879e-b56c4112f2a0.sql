-- =========================================================================
-- M2 — Read Surface (api_read views)
-- Phase 5, Milestone 2. Per M2_DESIGN_NOTE.md (approved 2026-07-20).
--
-- Contract:
--   * api_read is the ONLY read surface PostgREST exposes to clients beyond public.
--   * Views are plain (non-SECURITY-DEFINER) so base-table RLS applies to the caller.
--   * Function-backed views wrap SECURITY DEFINER resolvers for identity/health.
--   * GRANT SELECT to authenticated only. anon is never granted.
-- =========================================================================

CREATE SCHEMA IF NOT EXISTS api_read;
COMMENT ON SCHEMA api_read IS
  'M2 Read Surface. Only PostgREST-exposed schema besides public. Views only; no base tables. Read-only.';

GRANT USAGE ON SCHEMA api_read TO authenticated, service_role;

-- -------------------------------------------------------------------------
-- v_me — caller identity, tenant, active session, roles, orgunit scope.
-- Function-backed: wraps platform.resolve_request_context(auth.uid()).
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_me AS
SELECT
  r.person_id,
  r.tenant_id,
  r.session_id,
  r.orgunit_scope,
  r.role_keys,
  r.identity_status
FROM platform.resolve_request_context(auth.uid()) AS r;

COMMENT ON VIEW api_read.v_me IS 'Caller identity + resolved context. Single row (or none).';

-- -------------------------------------------------------------------------
-- v_sessions_current — active + closing sessions in the caller's tenant.
-- RLS on academic.sessions enforces tenant scoping.
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_sessions_current AS
SELECT
  s.id AS session_id,
  s.tenant_id,
  s.orgunit_id,
  s.code,
  s.state,
  s.calendar_kind,
  s.starts_on,
  s.ends_on,
  s.activated_at,
  s.closing_started_at
FROM academic.sessions s
WHERE s.state IN ('active', 'closing');

COMMENT ON VIEW api_read.v_sessions_current IS 'Non-archived sessions visible to caller (RLS-scoped).';

-- -------------------------------------------------------------------------
-- v_orgunits_scoped — orgunit subtree visible to caller (ltree serialized).
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_orgunits_scoped AS
SELECT
  o.id AS orgunit_id,
  o.tenant_id,
  o.parent_id,
  o.orgunit_type_id,
  o.code,
  o.name,
  o.path::text AS path,
  o.depth,
  o.status
FROM tenancy.orgunits o;

COMMENT ON VIEW api_read.v_orgunits_scoped IS 'Orgunits visible to caller (RLS-scoped). ltree serialized to text.';

-- -------------------------------------------------------------------------
-- v_persons_directory — active people in caller's orgunit scope.
-- No soft-deleted rows. PII limited to display fields the caller already
-- has policy access to.
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_persons_directory AS
SELECT
  p.id AS person_id,
  p.tenant_id,
  p.orgunit_id,
  p.display_name,
  p.status
FROM identity.persons p
WHERE p.status = 'active';

COMMENT ON VIEW api_read.v_persons_directory IS
  'Active persons in caller-visible orgunits (RLS-scoped). Minimal projection; no PII beyond display_name.';

-- -------------------------------------------------------------------------
-- v_arrangements_current — published arrangements for visible sessions.
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_arrangements_current AS
SELECT
  a.id AS arrangement_id,
  a.tenant_id,
  a.orgunit_id,
  a.session_id,
  a.arrangement_date,
  a.title,
  a.status,
  a.file_url,
  a.file_type,
  a.published_at,
  a.superseded_at,
  a.run_id
FROM ops.arrangements a
WHERE a.status = 'published'
  AND a.superseded_at IS NULL;

COMMENT ON VIEW api_read.v_arrangements_current IS 'Currently-effective published arrangements (RLS-scoped).';

-- -------------------------------------------------------------------------
-- v_arrangements_own_drafts — drafts authored by the caller.
-- Filtered to uploaded_by = caller's person id; RLS still gates rows.
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_arrangements_own_drafts AS
SELECT
  a.id AS arrangement_id,
  a.tenant_id,
  a.orgunit_id,
  a.session_id,
  a.arrangement_date,
  a.title,
  a.status,
  a.edit_count,
  a.uploaded_by,
  a.last_edited_by,
  a.scheduled_publish_at,
  a.created_at,
  a.updated_at
FROM ops.arrangements a
WHERE a.status = 'draft'
  AND a.uploaded_by = (
    SELECT person_id FROM platform.resolve_request_context(auth.uid()) LIMIT 1
  );

COMMENT ON VIEW api_read.v_arrangements_own_drafts IS 'Draft arrangements authored by the caller (RLS-scoped).';

-- -------------------------------------------------------------------------
-- v_weekly_ledger — weekly substitution counts within caller's scope.
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_weekly_ledger AS
SELECT
  l.id AS ledger_id,
  l.tenant_id,
  l.orgunit_id,
  l.session_id,
  l.teacher_person_id,
  l.arrangement_id,
  l.arrangement_date,
  l.week_start,
  l.period
FROM ops.weekly_sub_ledger l;

COMMENT ON VIEW api_read.v_weekly_ledger IS 'Per-teacher weekly substitution ledger entries (RLS-scoped).';

-- -------------------------------------------------------------------------
-- v_ingestion_candidates_open — candidates awaiting human confirmation.
-- Payload/provenance excluded from list view; fetched per-item in M4+.
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_ingestion_candidates_open AS
SELECT
  c.id AS candidate_id,
  c.tenant_id,
  c.orgunit_id,
  c.session_id,
  c.candidate_type,
  c.candidate_schema_version,
  c.external_key,
  c.confidence,
  c.state,
  c.created_at,
  c.updated_at
FROM ingestion.candidates c
WHERE c.state IN ('pending_validation', 'awaiting_review');

COMMENT ON VIEW api_read.v_ingestion_candidates_open IS
  'Open ingestion candidates (RLS-scoped). Payload omitted from list projection.';

-- -------------------------------------------------------------------------
-- v_session_health — latest health-check snapshot for the caller's session.
-- Function-backed: wraps academic.validate_session_health(session_id).
-- Session_id derived from caller context; no client-supplied id.
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW api_read.v_session_health AS
SELECT
  ctx.session_id,
  h.check_name,
  h.passed,
  h.detail
FROM platform.resolve_request_context(auth.uid()) AS ctx
CROSS JOIN LATERAL academic.validate_session_health(ctx.session_id) AS h
WHERE ctx.session_id IS NOT NULL;

COMMENT ON VIEW api_read.v_session_health IS
  'Session health snapshot for caller''s active session. Function-backed.';

-- -------------------------------------------------------------------------
-- Grants — SELECT to authenticated only. anon never granted.
-- -------------------------------------------------------------------------
GRANT SELECT ON api_read.v_me                          TO authenticated;
GRANT SELECT ON api_read.v_sessions_current            TO authenticated;
GRANT SELECT ON api_read.v_orgunits_scoped             TO authenticated;
GRANT SELECT ON api_read.v_persons_directory           TO authenticated;
GRANT SELECT ON api_read.v_arrangements_current        TO authenticated;
GRANT SELECT ON api_read.v_arrangements_own_drafts     TO authenticated;
GRANT SELECT ON api_read.v_weekly_ledger               TO authenticated;
GRANT SELECT ON api_read.v_ingestion_candidates_open   TO authenticated;
GRANT SELECT ON api_read.v_session_health              TO authenticated;

-- Service role reads base tables directly; api_read grants deliberately omitted.

-- -------------------------------------------------------------------------
-- Ownership: views are owned by postgres (default). This is intentional —
-- non-SECURITY-DEFINER views execute with the CALLING role's privileges,
-- so RLS on base tables applies to the caller (authenticated). This is the
-- normative model per docs/v2/api/CONTEXT_PROPAGATION_MODEL.md.
-- -------------------------------------------------------------------------

-- Explicitly force security_invoker semantics on PG15+ so future PG upgrades
-- do not silently switch to security_definer view behaviour.
ALTER VIEW api_read.v_me                          SET (security_invoker = true);
ALTER VIEW api_read.v_sessions_current            SET (security_invoker = true);
ALTER VIEW api_read.v_orgunits_scoped             SET (security_invoker = true);
ALTER VIEW api_read.v_persons_directory           SET (security_invoker = true);
ALTER VIEW api_read.v_arrangements_current        SET (security_invoker = true);
ALTER VIEW api_read.v_arrangements_own_drafts     SET (security_invoker = true);
ALTER VIEW api_read.v_weekly_ledger               SET (security_invoker = true);
ALTER VIEW api_read.v_ingestion_candidates_open   SET (security_invoker = true);
ALTER VIEW api_read.v_session_health              SET (security_invoker = true);
