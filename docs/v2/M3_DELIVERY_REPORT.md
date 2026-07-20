---
Status: Delivered
Milestone: M3 — Session Lifecycle API
Phase: 5
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# M3 Delivery Report — Session Lifecycle API

## 1. Summary

M3 shipped the first **write surface** of Phase 5: four Edge Function commands that expose the Phase-4 session-rollover RPCs as authenticated, audited, capability-gated HTTP endpoints. The audit-write path used by every future command was materialised here (`audit.record_event`), and the capability catalogue (`platform.role_capabilities`) was added so the M1 `withContext.requireCapabilities` gate has a real backing table.

Zero business logic was moved out of the database. Edge Functions remain thin orchestrators — authenticate, resolve context, validate input, invoke RPC, audit, translate. All lifecycle rules stay in the frozen Phase-4 SECURITY DEFINER functions.

## 2. Deliverables

### Database
- `platform.role_capabilities(role_key, capability_key)` — new catalog table, RLS on, `authenticated` read-only.
- Seeded capabilities:
  - `session.rollover.execute` → `platform_operator`, `tenant_admin`
  - `session.rollover.rollback` → `platform_operator`, `tenant_admin`
- `audit.record_event(...)` — SECURITY DEFINER; maps application shape onto the frozen `audit.events` columns; stream key `tenant:<uuid>:YYYY-MM`; EXECUTE granted to `authenticated`, `service_role` only.

### Edge Functions (all under `withContext`)
| Function | Method | Capability | Notes |
|---|---|---|---|
| `session-health` | GET/POST | *(none)* | Read-only pre-flight; audits `read_sensitive`. |
| `session-rollover-begin` | POST | `session.rollover.execute` | Idempotent — returns existing draft with `duplicate_call = true`. |
| `session-rollover-finalize` | POST | `session.rollover.execute` | Irreversible. |
| `session-rollover-rollback` | POST | `session.rollover.rollback` | Guarded by state + `rollover_finalized_at IS NULL`. |

### Shared code
- `supabase/functions/_shared/session.ts` — body parsers (`readJson`, `assertUuid`), tenant-scoped `verifySessionInTenant`, and `mapRolloverError` translating Postgres error codes → API catalogue.
- `supabase/functions/_shared/context.ts` — capability lookup fixed to consult `platform.role_capabilities` (was previously wired to a non-existent `role_mode_grants.capability_key` column; this was latent because M1 shipped no endpoint that used `requireCapabilities`).
- `supabase/functions/_shared/errors.ts` — added `INVALID_INPUT`, `SESSION_NOT_FOUND`, `SESSION_STATE_INVALID`, `SESSION_HEALTH_FAILED`.

### Documentation
- `docs/v2/api/session-lifecycle.md` — full contract, deterministic failure matrix, authorization matrix.
- `docs/v2/api/errors.md` — new codes appended.
- `docs/v2/api/API_OWNERSHIP_MATRIX.md` bumped to v1.2 with five new rows (4 endpoints + `audit.record_event`).

## 3. Compliance

| Constraint | Status |
|---|---|
| ADR-011 (identity/domain separation) | ✔ — actor is always `ctx.personId`, never auth uid. |
| ADR-012 (defense in depth) | ✔ — capability gate + tenant-scoped RLS lookup + RPC's own admin re-check. |
| ADR-014 (session lifecycle rules) | ✔ — all state transitions delegated to frozen Phase-4 RPCs. |
| `CONTEXT_PROPAGATION_MODEL.md` | ✔ — no cross-statement GUC reliance; every state change is a single RPC. |
| Audit backbone (M7) | ✔ — single append-only path; monotonic per-tenant stream sequence. |
| Base tables never exposed | ✔ — no new PostgREST tables introduced. |

## 4. Idempotency & failure recovery

Documented in `session-lifecycle.md` §Deterministic failure matrix. Highlights:
- Repeated `-begin` → same successor id, `duplicate_call = true`, second audit row.
- Repeated / late `-finalize` / `-rollback` → `SESSION_STATE_INVALID` (never partial success).
- Concurrent execution → RPC-level `SELECT … FOR UPDATE` serialises; losers observe deterministic error.
- Cross-tenant / archived session → `SESSION_NOT_FOUND` / `SESSION_STATE_INVALID`.

## 5. Audit completeness

Every command emits exactly one `audit.events` row with `correlation_id`, `tenant_id`, `session_id`, `actor_person_id`, `event_kind='session.lifecycle'`, `event_subkind` mapped to the action, subject `entity_schema/entity_table/entity_id`, and a minimal PII-free payload. Rollback events carry `references_operation: 'rollover_began'` for auditor linkage back to the original begin.

## 6. Verification performed

- **Deploy**: all four functions deployed successfully.
- **Fail-closed smoke tests** (executed):
  - `GET /session-health` with malformed Bearer → 401 `AUTH_INVALID` with correlation id.
  - `POST /session-rollover-begin` with no Authorization → 401 `AUTH_MISSING` with correlation id.
- **Migration linter**: no new WARN/ERROR introduced by this milestone (pre-existing INFO/WARN entries carry over from earlier phases and are tracked separately).

## 7. Not verified in this milestone (deferred to standing gate)

Per the RLS Deployment Verification Checklist and the M3 test plan, the following require a **non-privileged JWT harness** which is a standing gate maintained across milestones:
- Positive-path RPC execution as a real tenant admin (health, begin, finalize, rollback happy paths).
- Cross-tenant admin returning `SESSION_NOT_FOUND`.
- Reviewer / teacher / read-only receiving `CAPABILITY_DENIED`.
- Idempotency second-call behaviour end-to-end.
- Audit sequence continuity across a full run.

These are wired in the test plan (`session-lifecycle.md` authorization matrix) and will execute as part of the non-privileged JWT harness gate before any production cutover, per `RLS_DEPLOYMENT_VERIFICATION_CHECKLIST.md`.

## 8. Known limitations / assumptions

- `role_capabilities` is currently seeded for M3 only. Future milestones append their own capability rows in the same PR that ships the endpoint (matching the API Ownership Matrix rule).
- `audit.record_event`'s `stream_key` is `tenant:<uuid>:YYYY-MM`. Sequence continuity is per stream, not global; audit consumers must group by `stream_key` when asserting monotonicity.
- Rollback is capability-gated identically to execute for `tenant_admin` today. If the operational model later requires a strict separation, revoke `session.rollover.rollback` from `tenant_admin` in a follow-up migration — no code change required.

## 9. Files

**Created**
- `supabase/functions/session-health/index.ts`
- `supabase/functions/session-rollover-begin/index.ts`
- `supabase/functions/session-rollover-finalize/index.ts`
- `supabase/functions/session-rollover-rollback/index.ts`
- `supabase/functions/_shared/session.ts`
- `docs/v2/api/session-lifecycle.md`
- `docs/v2/M3_DELIVERY_REPORT.md`

**Modified**
- `supabase/functions/_shared/context.ts` (capability lookup → `role_capabilities`)
- `supabase/functions/_shared/errors.ts` (new codes)
- `docs/v2/api/errors.md`
- `docs/v2/api/API_OWNERSHIP_MATRIX.md` (v1.1 → v1.2)

**Database (via migration)**
- `platform.role_capabilities` (+ seed rows)
- `audit.record_event(uuid,uuid,uuid,uuid,text,text,uuid,text,jsonb)`

## 10. Ready for review

M3 is submitted for review. Awaiting decision before M4 begins.
