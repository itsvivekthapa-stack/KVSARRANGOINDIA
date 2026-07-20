---
Status: Draft — Awaiting Design Review
Milestone: M1 — Context & Auth Middleware
Phase: 5
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Depends on: PHASE-5-IMPLEMENTATION-PLAN.md v1.0 (approved), ADR-011, ADR-012
---

# M1 — Context & Auth Middleware — Design Note

Design-first per Phase-4 discipline. **No implementation until this note is reviewed and approved.**

## 1. Objective

Deliver the single, mandatory entry pipeline that every Phase-5 Edge Function will use to (a) authenticate the caller, (b) resolve their canonical tenant / session / orgunit / role context, (c) propagate that context to the database so Phase-4 RLS resolvers see it, and (d) apply defense-in-depth checks at the service layer per ADR-012 A1.

This milestone ships **no user-visible features**. It ships the primitive every subsequent milestone depends on.

## 2. Scope

**In scope**
- `ContextService` module (pure TS, injected `SupabaseClient`).
- Request-scoped GUC propagation: `app.tenant_id`, `app.person_id`, `app.session_id`, `app.orgunit_scope`.
- `withContext(handler)` higher-order function that every Edge Function wraps.
- Defense-in-depth guard `requireCapability(cap)` — never the sole gate.
- Correlation ID generation and propagation (feeds the Observability doc).
- One reference Edge Function `system-version` proving the pipeline end-to-end.
- Contract tests + RLS integration test proving context reaches the DB.
- Three approval-required docs (API Ownership Matrix, Request Lifecycle, Observability).

**Out of scope (deferred to later milestones)**
- Read views (M2), session endpoints (M3), ingestion (M4+), publishing (M7).
- Break-glass endpoint (M11 hardening; schema already exists from Phase 4).
- Rate limiting (deferred; noted in Observability doc as a follow-up).

## 3. Component Design

```text
Edge Function entry
   │
   ▼
withContext(handler)
   ├── parse Authorization → Supabase JWT
   ├── ContextService.resolve(jwt)
   │     ├── identity.identities  → person_id
   │     ├── identity.person_roles (effective now) → roles
   │     └── academic.sessions (active for tenant) → session_id, tenant_id, orgunit_scope
   ├── open request-scoped PG connection
   ├── SET LOCAL app.tenant_id / person_id / session_id / orgunit_scope
   ├── attach correlation_id
   ├── run handler(ctx, req)
   └── on error → AuditService.recordFailure(correlation_id)
```

**Key rules**
- `ContextService` **never** trusts client-supplied tenant/session/orgunit — always derived server-side from the JWT.
- Missing/expired/ambiguous context → `401` or `409` with a stable error code; **never** fall through to a permissive default.
- The DB connection is closed at end of request; GUCs never leak because `SET LOCAL` is transaction-scoped.
- Application `requireCapability` failure returns `403` **in addition to** RLS — if RLS would have allowed but capability denies, we still refuse (defense in depth).

## 4. Error Codes (initial)

| Code | HTTP | Meaning |
|---|---|---|
| `AUTH_MISSING` | 401 | No/invalid JWT |
| `AUTH_EXPIRED` | 401 | Expired JWT |
| `CONTEXT_NO_IDENTITY` | 403 | JWT valid but no `identity.identities` row |
| `CONTEXT_NO_ACTIVE_SESSION` | 409 | Tenant has no active session |
| `CONTEXT_AMBIGUOUS` | 409 | Multiple candidate tenants/sessions |
| `CAPABILITY_DENIED` | 403 | Defense-in-depth denial |
| `INTERNAL` | 500 | Unhandled; correlation_id returned |

Enumerated formally in `docs/v2/api/errors.md` alongside future codes.

## 5. Data Flow (happy path)

1. Client sends request with `Authorization: Bearer <jwt>`.
2. `withContext` verifies JWT via Supabase Auth.
3. `ContextService.resolve` loads identity → roles → active session (single round-trip via a security-definer helper `platform.resolve_request_context(auth_uid)` returning a composite).
4. `withContext` obtains a PG connection, issues `SET LOCAL` per GUC, generates a `correlation_id` (uuid v7).
5. Handler runs; all queries use the same connection so RLS sees the GUCs.
6. Response includes `X-Correlation-Id`, `X-API-Version`, `X-Schema-Version`.

## 6. Testing Strategy (must all be green to close M1)

- **Unit:** `ContextService` with mocked client — all seven error codes reproduced; happy path returns a fully-populated `RequestContext`.
- **Contract:** `system-version` endpoint — request/response fixture including headers.
- **RLS integration (CI, non-privileged role):** proves that identical queries return different rows depending on `SET LOCAL app.*`; and that a missing GUC yields **zero rows** (default-deny).
- **Defense-in-depth:** simulate a JWT whose RLS would permit but capability map denies → 403 recorded in audit.

## 7. Deliverables

1. `supabase/functions/_shared/context.ts` — `ContextService`, `withContext`, `RequestContext` type.
2. `supabase/functions/_shared/audit.ts` — thin wrapper around Phase-4 `audit.next_sequence()` + `audit.events`.
3. `supabase/functions/_shared/errors.ts` — error shape + code enum.
4. `supabase/functions/system-version/index.ts` — reference endpoint.
5. Migration: `platform.resolve_request_context(uuid)` security-definer helper (read-only; no writes).
6. Tests across all four tiers.
7. Docs: **API Ownership Matrix**, **Request Lifecycle**, **Observability** (§21 of the plan).
8. `docs/v2/M1_DELIVERY_REPORT.md`.

## 8. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Silent context leakage across requests | `SET LOCAL` only; one PG connection per request; explicit `RESET` on connection release; test asserts GUCs are null on a fresh connection. |
| Extra DB round-trip per request | Single composite-returning security-definer resolver; cached per-request in the closure. |
| Defense-in-depth diverging from RLS | Capability map lives in `platform.role_mode_grants` (already exists) — one source of truth; app reads it, doesn't redefine it. |
| Correlation IDs not reaching audit | `AuditService` requires `correlation_id`; type system rejects calls without it. |

## 9. Rollback

M1 introduces one new SECURITY DEFINER function and one shared TS module. Rollback = drop the function + revert the edge function bundle. No canonical data is written by M1.

## 10. Definition of Done

- All tests green in CI under a genuine non-privileged role.
- All three approval-required docs merged.
- `system-version` reachable end-to-end via `curl` with a valid JWT.
- Delivery report accepted by user before M2 begins.

---

**Status:** Awaiting design review. On approval, implementation begins immediately with the migration + shared modules, then the reference endpoint, then the three docs.
