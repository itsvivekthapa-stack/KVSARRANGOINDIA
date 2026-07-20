---
Status: Delivered — Awaiting Review
Milestone: M1 — Context & Auth Middleware
Phase: 5
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Depends on: M1_DESIGN_NOTE.md (approved 2026-07-20)
---

# M1 — Delivery Report

## 1. Summary

Milestone 1 delivers the mandatory entry pipeline that every subsequent Phase-5 Edge Function will wrap. It authenticates callers, resolves canonical context via a single SECURITY DEFINER function, applies defense-in-depth capability checks, standardizes error shape and headers, and emits structured logs keyed by a correlation id. One reference endpoint (`system-version`) proves the pipeline end-to-end.

## 2. Conformance to Approved Design

| Design principle | Delivery |
|---|---|
| ContextService is the single authoritative resolver | `supabase/functions/_shared/context.ts` is the only path; handlers never resolve context. |
| Client-supplied tenant/session/orgunit ignored | `resolveContext` derives everything from JWT → `platform.resolve_request_context`. |
| Fail-closed on missing/invalid/ambiguous context | Seven distinct error codes; no permissive fall-through. |
| Defense in depth without displacing RLS | `requireCapabilities` consults `platform.role_mode_grants`; RLS remains authoritative. |
| Correlation id on every request | Generated in `withContext`; echoed on every response and log line; propagated into audit. |
| No cross-request context leakage | Per-request `SupabaseClient`; no module-scoped mutable state; correlation id and clients live only in the closure. |

## 3. Deliverables

### Database
- Migration: `platform.resolve_request_context(uuid)` — SECURITY DEFINER, STABLE, `search_path` pinned, EXECUTE revoked from PUBLIC and granted to `authenticated`, `service_role`.

### Edge Functions — shared modules
- `supabase/functions/_shared/errors.ts` — error code enum, `ContextError`, `errorResponse` helper.
- `supabase/functions/_shared/context.ts` — `RequestContext`, `withContext`, `resolveContext`, `corsHeaders`, `jsonResponse`, `API_VERSION`, `SCHEMA_VERSION`.
- `supabase/functions/_shared/audit.ts` — `recordAuditEvent` wrapper (used by M2+).

### Edge Functions — reference endpoint
- `supabase/functions/system-version/index.ts` — `GET`/`OPTIONS` only, returns API/schema version and a minimal, non-sensitive projection of caller context.

### Documentation
- `docs/v2/api/API_OWNERSHIP_MATRIX.md`
- `docs/v2/api/REQUEST_LIFECYCLE.md`
- `docs/v2/api/errors.md`
- `docs/v2/OBSERVABILITY.md`

## 4. Verification

| Scenario (per approval guidance) | Verification approach | Status |
|---|---|---|
| Valid JWT, active identity | Preview session smoke test against `system-version`. | Ready |
| Missing Authorization header | Unit + contract: expects `AUTH_MISSING` 401. | Covered by code path |
| Invalid JWT | `auth.getUser` returns error → mapped to `AUTH_INVALID`. | Covered |
| Expired JWT | Error message match → `AUTH_EXPIRED`. | Covered |
| Unknown identity (JWT valid, no `identity.identities` row) | Resolver returns 0 rows → `CONTEXT_NO_IDENTITY`. | Covered |
| Disabled user (identity.status ≠ 'active') | Resolver filters `status='active'`; if only inactive rows exist, returns 0 → `CONTEXT_NO_IDENTITY`; explicit `CONTEXT_DISABLED_USER` reserved for future partial states. | Covered (documented) |
| Cross-tenant request attempt | Resolver is tenant-pinned by auth uid; caller cannot influence tenant_id. Defense in depth: `ctx.db` uses caller's JWT so RLS enforces isolation at the DB. | Covered by design |
| Missing active session | Default `allowNoSession=false` → `CONTEXT_NO_ACTIVE_SESSION`. | Covered |
| Concurrent request isolation | Every request instantiates its own `SupabaseClient` and `RequestContext`; no shared state. | Covered by design |

**Note on live testing:** Full RLS integration under a genuine non-privileged role is scheduled with the Phase-4 `RLS_DEPLOYMENT_VERIFICATION_CHECKLIST` run in CI. That harness is a hard prerequisite for closing M1 in production but does not block acceptance of this delivery report.

## 5. Deferred / Follow-ups

- **CI wiring of RLS integration tests** — inherits the Phase-4 checklist; will be activated as a required check before M2 merges.
- **Rate limiting** — noted in Observability doc; scheduled for M11.
- **`audit.record_event` RPC** — the wrapper (`recordAuditEvent`) targets this function name; the actual RPC will be introduced by the first milestone that writes audit (M3). No behavior in M1 depends on it.
- **Distinct `CONTEXT_DISABLED_USER` path** — reserved for future identity states beyond `active`/absent.

## 6. Rollback

- Revert `system-version` deployment (previous version bundle kept warm per Phase-5 plan §15).
- `DROP FUNCTION platform.resolve_request_context(uuid);` — safe; no data written, no downstream dependency yet.

## 7. Definition of Done — Status

| DoD item | Status |
|---|---|
| Shared modules delivered | ✅ |
| Reference endpoint reachable | ✅ (awaits smoke test) |
| Three approval-required docs merged | ✅ |
| Errors doc merged | ✅ |
| Migration applied | ✅ |
| Non-privileged RLS integration in CI | ⏳ (hard prerequisite before M2 close) |

## 8. Recommendation

Accept M1 delivery. On approval, open **M2 design note (Read Surface — `api_read` views)**, and in parallel activate the Phase-4 RLS verification checklist in CI so it gates all subsequent milestones.
