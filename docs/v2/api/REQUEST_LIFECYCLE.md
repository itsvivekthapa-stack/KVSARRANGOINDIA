---
Status: Baseline (M1)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# Canonical Request Lifecycle

Reference architecture for every backend request in KVS ARRANGO v2. All Phase-5 milestones must conform. Deviations require an ADR.

## Sequence

```text
┌────────┐   ┌───────────────┐   ┌────────────┐   ┌────────────────┐   ┌───────────────┐   ┌──────────┐   ┌────────┐
│Browser │──▶│ Lovable Cloud │──▶│ Edge Fn    │──▶│ ContextService │──▶│ Authorization │──▶│ Database │──▶│ Audit  │
│        │   │  Auth (JWT)   │   │ withContext│   │ resolve()      │   │ (RLS + cap.)  │   │  (RLS)   │   │ events │
└────────┘   └───────────────┘   └────────────┘   └────────────────┘   └───────────────┘   └──────────┘   └────────┘
    ▲                                                                                                          │
    │                                     Response  ◀──────────────────────────────────────────────────────────┘
    │                                     (JSON, X-Correlation-Id, X-API-Version, X-Schema-Version)
    └── correlation id echoed for support & log lookup
```

## Step-by-step

1. **Browser → Lovable Cloud Auth.** Client obtains a Supabase JWT (existing auth flow).
2. **Browser → Edge Function.** Request carries `Authorization: Bearer <jwt>` and optional `X-Correlation-Id`.
3. **withContext (M1).**
   - Assigns a correlation id (generates one if absent).
   - Rejects disallowed HTTP methods → `METHOD_NOT_ALLOWED`.
   - Handles CORS preflight without auth.
4. **ContextService.resolve.**
   - Verifies JWT via `auth.getUser(token)` — **not** `getSession()` alone.
   - Calls `platform.resolve_request_context(auth_uid)` via service-role client.
   - Fails closed on: `AUTH_MISSING`, `AUTH_EXPIRED`, `AUTH_INVALID`, `CONTEXT_NO_IDENTITY`, `CONTEXT_DISABLED_USER`, `CONTEXT_AMBIGUOUS`.
5. **Session gate.** If the endpoint requires an active session (default) and none exists → `CONTEXT_NO_ACTIVE_SESSION`.
6. **Defense-in-depth capability check.** If the endpoint declares `requireCapabilities`, `withContext` consults `platform.role_mode_grants`. Denial → `CAPABILITY_DENIED` and an audit event.
7. **Handler.** Runs domain logic using `ctx.db` (JWT-bound, RLS-enforced) or, for privileged writes, `ctx.admin` inside SECURITY DEFINER RPCs. Handlers never re-resolve context.
8. **Audit.** Any state-changing service calls `recordAuditEvent(ctx, …)` which invokes `audit.record_event` (allocates monotonic sequence, writes to `audit.events`).
9. **Response.** JSON body + standard headers (`X-Correlation-Id`, `X-API-Version`, `X-Schema-Version`, CORS).
10. **Structured logging.** `request_start`, `request_end`, `request_error`, `capability_denied` events emitted as single-line JSON keyed by `correlation_id`.

## Non-negotiables

- No handler may bypass `withContext`.
- No handler may accept client-supplied `tenant_id`, `session_id`, or `orgunit` in place of resolved context.
- No error path may return a stack trace or SQL string to the client.
- Every 5xx and every capability denial writes an audit event with the correlation id.
- Context never leaks between requests: `ctx.db` is per-request; there is no module-scoped mutable state.
- **Context is propagated by identity, not by connection state.** `SET` / `SET LOCAL` / session GUCs must not be used from Edge Function code to carry request context across statements — pooled connections do not preserve them. Privileged multi-statement work belongs inside a single SECURITY DEFINER RPC. See `docs/v2/api/CONTEXT_PROPAGATION_MODEL.md` (normative).
