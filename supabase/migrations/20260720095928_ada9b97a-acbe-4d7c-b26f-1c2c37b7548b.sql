-- Phase 6 · M1: expose api_read schema to PostgREST.
-- The api_read schema was created in Phase 5 (M2) but never added to the
-- Data API exposed-schemas list. Frontend integration cannot proceed without
-- this because PostgREST refuses to serve schemas not on the allow-list.
--
-- security note: api_read views are already SECURITY INVOKER and subject to
-- caller-side RLS. Exposing the schema does not weaken tenant isolation
-- (ADR-012); it only makes the already-authorized views reachable.

ALTER ROLE authenticator SET pgrst.db_schemas = 'public, api_read';

-- Ensure PostgREST role can traverse the schema (no privilege escalation:
-- the views themselves already grant SELECT to authenticated per M2).
GRANT USAGE ON SCHEMA api_read TO anon, authenticated, service_role;

-- Reload PostgREST config so the new exposed-schemas list is picked up
-- without waiting for the next connection cycle.
NOTIFY pgrst, 'reload config';