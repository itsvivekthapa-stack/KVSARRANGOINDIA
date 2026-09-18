# M7 Delivery Report — Arrangement Publish & Ledger

Status: **Delivered**
Date: 2026-07-20
Author: Lead Software Engineer
Design Note: `docs/v2/M7_DESIGN_NOTE.md`
Governing ADRs: ADR-003, ADR-004, ADR-007, ADR-012, ADR-014

## 1. Scope Delivered

- Publish state machine: `draft`/`scheduled` → `published`, plus supersede-on-republish for the same `(session, orgunit, arrangement_date)`.
- Weekly substitution cap (default 6) enforced transactionally inside `ops.publish_arrangement_run`.
- Stale-input guard: service recomputes/reads the run's stored `input_hash` via `api_read.v_arrangement_run` under caller RLS and passes it to the RPC, which rejects on mismatch (ADR-007).
- Idempotent ledger writes via `ux_weekly_sub_ledger_dedupe(arrangement_id, teacher_person_id, period)`.
- Schedule / unschedule paths.
- Cap-preview dry-run endpoint.
- Read view `api_read.v_weekly_sub_count` (live vs total counts).

## 2. Files

**Migration**: capabilities `arrangement.publish` / `arrangement.schedule`; unique index; four SECURITY DEFINER RPCs (`publish_arrangement_run`, `schedule_arrangement_run`, `unschedule_arrangement_run`, `preview_arrangement_cap`); `ops.iso_week_start` helper; `api_read.v_weekly_sub_count` view. All new functions `SECURITY DEFINER`, `SET search_path`, `REVOKE ... FROM PUBLIC`, `GRANT EXECUTE ... TO service_role`.

**Service**: `supabase/functions/_shared/arrangement/publish-service.ts` — orchestration, hash retrieval, RPC invocation, audit. No business logic.

**Edge Functions**:
- `arrangement-publish/index.ts`
- `arrangement-schedule/index.ts`
- `arrangement-unschedule/index.ts`
- `arrangement-cap-preview/index.ts`

All four deployed.

**Docs**:
- `docs/v2/api/arrangement-publish.md` (new)
- `docs/v2/api/API_OWNERSHIP_MATRIX.md` — M7 additions block (+9 rows)
- `docs/v2/api/errors.md` — +5 codes

## 3. Architecture Compliance

| Concern | How M7 satisfies it |
|---|---|
| ADR-004 (weekly caps) | Enforced inside RPC; cap is a parameter, not a client claim. |
| ADR-007 (deterministic core) | Engine untouched; snapshot hash guards prevent publishing stale outputs. |
| ADR-012 (no privileged bypass) | Snapshot hash sourced via `api_read` view under caller RLS. RPCs are the only privileged write path; `EXECUTE` restricted to `service_role`. |
| ADR-014 (session lifecycle) | Publish rejected unless session ∈ {active, closing}. |
| Context Propagation Model | All endpoints use `withContext` with `requireCapabilities`; no custom auth logic. |

## 4. Verification

- **Migration**: applied cleanly. Security linter warnings after migration are pre-existing (unrelated to M7 objects); all new M7 functions set `search_path`, revoke `PUBLIC`, and only grant `service_role` — none of the new functions surface in the delta.
- **Deploy**: four Edge Functions deployed successfully.
- **Static purity of engine**: unchanged from M6 — publish service is explicitly impure and isolated from `engine/**`.

### Deferred (per plan)

- Cron trigger that fires `scheduled_publish_at` → executes publish: **M8** (Scheduling & Background Jobs).
- Notification delivery for published arrangements: **M9**.
- Golden-fixture parity for publish flow: **M10** (shadow mode).
- Property tests for cap arithmetic + supersede selection: **M11** (hardening).

## 5. Known Limitations / Assumptions

- Weekly cap constant lives in the service (default 6) and is passed as an RPC argument. Making it tenant-configurable will require a future ADR + settings table.
- `input_hash` freshness check uses the *stored* hash rather than re-projecting canonical data. This detects run-time drift only when a subsequent generation writes a different hash for the same run — sufficient for M7's guarantee ("this specific run has not been mutated") but not a full canonical-diff. Full re-projection is scheduled with M10 shadow-mode parity work.
- Supersede is `(session, orgunit, date)`-scoped. Two runs for the same tuple in flight will both publish; the second wins and marks the first `superseded`. This is intentional (last-writer-wins) but should be surfaced in the admin UI.

## 6. Next

Proceeding to **M8 — Scheduling & Background Jobs**: cron-driven scheduled publish execution, ingestion cleanup, session-health rechecks, ledger integrity sweeps, idempotency proofs.
