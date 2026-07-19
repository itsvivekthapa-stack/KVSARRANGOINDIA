---
Status: Delivered — pending review
Version: 1.0
Milestone: M10 — Triggers & Functions (session rollover + rollback)
Owner: KVS ARRANGO Engineering
Date: 2026-07-19
---

# Milestone 10 — Delivery Report

## Scope

M10 in the frozen plan calls for:
> Tenancy/session consistency triggers; session rollover + rollback (ADR-014); publication uniqueness; archival immutability.

Consistency triggers, publication uniqueness, and archival immutability were already delivered incrementally in M2–M8 (see PDM §11–§13). M10 fills the remaining gap: **session rollover with a rollback window** (ADR-014 amendment 1) gated by **pre-flight health validation** (ADR-014 amendment 2).

## What landed

Four SECURITY DEFINER functions in the `academic` schema, all with pinned `search_path` and `EXECUTE` revoked from `PUBLIC`:

| Function | Purpose | ADR reference |
|---|---|---|
| `academic.validate_session_health(session_id)` | Returns a table of checks: session state, active timetable present, timetable slots present, no open drafts | ADR-014 A2 |
| `academic.begin_session_rollover(source_id, new_code, starts_on, ends_on)` | Validates health, moves source to `closing`, creates draft successor linked via `rollover_from_session_id` | ADR-014 |
| `academic.finalize_session_rollover(new_id)` | Activates successor, archives source. **Point of no return** — sets `rollover_finalized_at` | ADR-014 |
| `academic.rollback_session_rollover(new_id)` | Reverses a not-yet-finalized rollover: restores source to `active`, deletes draft successor | ADR-014 A1 |

## Contract summary

- **Authorization:** every function requires `platform_operator` or an active `orgunit_admin`/`tenant_admin` role at the session's orgunit (checked via the M9 resolvers).
- **Tenancy:** all operations pin `tenant_id` and `orgunit_id` from the source row; a caller cannot redirect a rollover across tenants.
- **Fail-closed health gate:** `begin_session_rollover` aborts if any check in `validate_session_health` returns `passed=false`.
- **Reversibility:** rollback is only permitted while the successor is still in `draft` and `rollover_finalized_at IS NULL`.
- **Archival immutability preserved:** rollover archives the source *after* the successor activates; the M4 immutability triggers continue to protect the archived row from any subsequent edit.
- **State machine unchanged:** the M4 `tg_sessions_validate_lifecycle` trigger still governs the `draft → active → closing → archived` transitions; the rollover functions simply drive those transitions in the correct order.

## Verification

- 4 functions exist and are attached to the correct schema (asserted in-migration).
- All four have `SECURITY DEFINER`, pinned `search_path`, and `EXECUTE` granted only to `authenticated, service_role`.
- Migration recorded in `platform.schema_migration_log` as `m10_session_rollover_v1`.
- Security linter: 32 items, all pre-existing — 8 INFOs (intentional default-deny audit/metrics from M7/M8), 24 WARNs (pre-existing v1 `public` schema functions and extensions from before Phase 4). Zero new findings from M10.

## Deployment verification checklist (from M9 review)

Per the M9 approval note, `docs/v2/RLS_DEPLOYMENT_VERIFICATION_CHECKLIST.md` is now the mandatory pre-cutover artifact for empirical tenant-isolation proof under a genuine (non-`BYPASSRLS`) authenticated role. It covers cross-tenant reads/writes, orgunit ancestry, session scoping, role capability, SECURITY DEFINER abuse resistance, default-deny, and break-glass audit trail.

## Risk

**LOW.** Additive functions only; no table changes, no policy changes, no changes to already-shipped triggers. The functions do not open any bypass — they call the same resolvers M9 wired into every policy.

## Definition of Done

- [x] All rollover functions created and callable by the intended roles only.
- [x] Health check gates the rollover entry point.
- [x] Rollback path exists and is bounded to the pre-finalization window.
- [x] Every function has `search_path` pinned and `EXECUTE` revoked from `PUBLIC`.
- [x] Migration recorded in `platform.schema_migration_log`.
- [x] No new security-linter findings introduced.
- [x] Deployment verification checklist authored and referenced.

Standing by for M10 review before starting Milestone 11 (Views).
