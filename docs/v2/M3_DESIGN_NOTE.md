---
Status: Design — Awaiting Review
Milestone: M3 — Session Lifecycle API
Phase: 5
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Depends on: M1 (Approved), M2 (Approved), ADR-014, CONTEXT_PROPAGATION_MODEL.md (normative)
---

# M3 Design Note — Session Lifecycle API

## 1. Goal

Expose the Phase-4 session-lifecycle RPCs (`academic.validate_session_health`, `begin_session_rollover`, `finalize_session_rollover`, `rollback_session_rollover`) as authenticated, audited, capability-gated Edge Function commands. This is the first **write surface** shipped in Phase 5 and therefore also establishes the audit-write pattern that every future command will follow.

## 2. Scope

**In scope**
- Four Edge Function commands under `/functions/v1/session-*`:
  - `session-health` — read-only pre-flight; wraps validator; no state change.
  - `session-rollover-begin` — creates draft successor session (ADR-014 A2 gate).
  - `session-rollover-finalize` — activates successor, archives source.
  - `session-rollover-rollback` — reverts draft, restores source (ADR-014 A1).
- Capability keys added to `platform.role_mode_grants` seed (`session.rollover.execute`, `session.rollover.rollback`). Only Primary Administrator role receives them by default.
- `AuditService` first real user: `audit.record_event` RPC introduced here (was reserved by M1) and invoked by every command.
- Contract fixtures per endpoint (request/response shape, error catalogue mapping).
- No client UI wiring in this milestone — a follow-up frontend PR consumes the endpoints.

**Out of scope**
- Frontend UI for rollover (a later PR).
- Cron-driven auto-rollover (never — ADR-014 mandates human trigger).
- Scheduled session-health scan feeding `metrics.*` (that is M8).
- Any change to Phase-4 rollover RPCs themselves.

## 3. Design decisions

### 3.1 One command per RPC — thin controllers
Each endpoint is a ~30-line handler wrapped by `withContext`. Business logic lives in the Phase-4 SECURITY DEFINER function. The handler:
1. Requires POST (except `session-health` which is GET).
2. Declares `requireCapabilities` where relevant (see 3.4).
3. Parses a minimal, typed body (`{ session_id?: uuid }` — optional because context supplies the default).
4. Invokes the RPC via `ctx.admin` (service-role) so the SECURITY DEFINER function's `search_path` and privilege boundary are honoured.
5. Writes an audit event via `AuditService.recordAuditEvent(ctx, …)`.
6. Returns the RPC's result verbatim (typed).

### 3.2 Session id resolution
The caller **cannot** target an arbitrary session. Rules:
- `session-health`: defaults to `ctx.sessionId`. If a body `session_id` is supplied it must belong to `ctx.tenantId` — verified server-side via a lookup with `ctx.db` (RLS-scoped). Any mismatch → `CONTEXT_AMBIGUOUS`.
- `session-rollover-begin` / `-finalize` / `-rollback`: **source session id is mandatory in body** and is verified via the same RLS-scoped lookup before the RPC is invoked. This prevents "wrong tenant" or "wrong orgunit" execution even in the presence of a bug in the RPC.

This is a deliberate double-check: RLS is authoritative, but the command surface also validates. Defense in depth per ADR-012.

### 3.3 Audit event shape
All four commands emit into `audit.events` with:
- `event_type = 'session.lifecycle'`
- `action` ∈ `{'health_checked','rollover_began','rollover_finalized','rollover_rolled_back'}`
- `aggregate_type = 'academic.session'`
- `aggregate_id = <session_id>` (source session for rollover, subject session for health)
- `actor_person_id = ctx.personId`
- `correlation_id = ctx.correlationId`
- `payload` = minimal JSON with target session code, successor id (when applicable), and validator summary counts. **No PII, no free-text.**

`audit.record_event` is a SECURITY DEFINER function that allocates the monotonic sequence (Phase-4 M7) and inserts. It is the **only** audit-write path; no handler ever writes to `audit.events` directly.

### 3.4 Capability matrix

| Endpoint | Method | Capability required | Notes |
|---|---|---|---|
| `session-health` | GET | *(none)* — every authenticated user can pre-flight their own session | RLS still applies. |
| `session-rollover-begin` | POST | `session.rollover.execute` | Primary Administrator only. |
| `session-rollover-finalize` | POST | `session.rollover.execute` | Same capability; irreversibility warning surfaced in payload. |
| `session-rollover-rollback` | POST | `session.rollover.rollback` | Distinct capability — narrower audience than execute. |

`requireCapabilities` in `withContext` is the enforcement point (M1 code path). Denial → `CAPABILITY_DENIED` + audit event, no RPC invocation.

### 3.5 Idempotency
- `session-health` is naturally idempotent.
- `session-rollover-begin` is idempotent by ADR-014 A1: if a draft successor already exists for the source session, the RPC returns the existing successor id without creating a second. The handler returns 200 in both cases and stamps the audit event with a `duplicate_call = true` flag when the RPC signals it.
- `session-rollover-finalize` / `-rollback` are guarded by the source session's state (Phase-4 triggers reject out-of-order calls). Handler surfaces those as `SESSION_STATE_INVALID` (new error code).

### 3.6 New error codes
Added to `docs/v2/api/errors.md`:

| Code | HTTP | Meaning |
|---|---|---|
| `SESSION_NOT_FOUND` | 404 | The provided `session_id` is not visible to the caller (RLS-filtered) or does not exist. |
| `SESSION_STATE_INVALID` | 409 | The requested transition is not legal for the session's current state. |
| `SESSION_HEALTH_FAILED` | 409 | `validate_session_health` returned one or more failed checks; details listed. |

Existing codes (`AUTH_*`, `CONTEXT_*`, `CAPABILITY_DENIED`, `INTERNAL`) are reused unchanged.

### 3.7 Context propagation compliance
Per `CONTEXT_PROPAGATION_MODEL.md` §4 checklist:
- No cross-statement GUC reliance — every state change is a single RPC call.
- All privileged work is inside SECURITY DEFINER RPCs (`academic.*_session_rollover`, `audit.record_event`).
- User-scoped reads (session id validation) use `ctx.db` so RLS applies.
- Tenant/session/orgunit derived exclusively from `platform.resolve_request_context`.

All four boxes tick.

## 4. Files to be created

```
supabase/functions/session-health/index.ts
supabase/functions/session-rollover-begin/index.ts
supabase/functions/session-rollover-finalize/index.ts
supabase/functions/session-rollover-rollback/index.ts
```

And a shared helper:

```
supabase/functions/_shared/session.ts   // typed body parsers, session-id verifier
```

Migration:

```
audit.record_event(...)                 // SECURITY DEFINER; monotonic sequence + insert
platform.role_mode_grants seed rows     // session.rollover.execute / .rollback
```

Documentation:

```
docs/v2/api/session-lifecycle.md        // OpenAPI-style contract for the family
docs/v2/api/errors.md                   // append SESSION_* codes
docs/v2/api/API_OWNERSHIP_MATRIX.md     // append four rows
```

## 5. Test plan

1. **Unit** — body parsers + session-id verifier (invalid uuid, cross-tenant id, missing id).
2. **Contract** — one recorded fixture per endpoint covering happy path + top three error codes.
3. **RLS integration** (non-privileged JWT harness — the standing gate):
   - Non-admin caller receives `CAPABILITY_DENIED` on `-begin` / `-finalize` / `-rollback`.
   - Admin in Tenant A cannot target a session in Tenant B (`SESSION_NOT_FOUND`).
   - `-finalize` before `-begin` returns `SESSION_STATE_INVALID`.
   - `-rollback` after `-finalize` returns `SESSION_STATE_INVALID`.
   - Every success writes exactly one `audit.events` row with matching `correlation_id`.
4. **Idempotency** — second `-begin` call returns same successor id + `duplicate_call = true`.
5. **Observability** — structured logs contain `request_start`, `request_end`, capability outcomes; audit sequence has no gaps across the run.

## 6. Risks & mitigations

| Risk | Mitigation |
|---|---|
| A finalize call with the wrong session id succeeds due to context ambiguity | Server-side id verification via `ctx.db` before RPC; RPC is tenant-checked internally too. |
| Capability granted to too broad a role by accident | Seed script is explicit; role_mode_grants insertions are audited; migration reviewed line-by-line. |
| `audit.record_event` becomes a bottleneck | Monotonic sequence uses advisory lock scoped to `(tenant_id, month)`; measured in Phase-4 with headroom. Metric added to `resolver_latency` sampling in M8. |
| Frontend called before backend deployed | Endpoints ship first; UI wiring is a separate PR (out of scope for M3). |

## 7. Definition of Done

- [ ] Four endpoints deployed under `withContext`.
- [ ] `audit.record_event` RPC created; EXECUTE granted only to `authenticated`, `service_role`.
- [ ] Role-mode grant seed applied; verified via query.
- [ ] All new error codes documented in `errors.md`.
- [ ] `session-lifecycle.md` contract file merged.
- [ ] `API_OWNERSHIP_MATRIX.md` bumped with four new rows.
- [ ] Unit + contract + RLS integration tests green.
- [ ] Audit sequence continuity verified for the test run.
- [ ] `M3_DELIVERY_REPORT.md` authored.

## 8. Rollback

- Redeploy previous Edge Function bundle (all four functions kept warm per Phase-5 plan §15).
- `DROP FUNCTION audit.record_event(...)` — safe if no dependent function; if M4 has already added dependents, keep the function and revert only the seed row insertions.

## 9. Not addressed (deferred)

- UI: rollover wizard, health dashboard tile — separate frontend milestone.
- Cross-tenant orchestration (rollover for multiple schools at once) — not a use case.
- Automated pre-rollover ingestion drain — considered and rejected; admins pause ingestion manually per runbook.

Awaiting review. No implementation begins until M3 design is approved.
