---
Status: Approved (auto — governed by existing ADRs)
Version: 1.0
Milestone: M7 — Arrangement Publish & Ledger
Date: 2026-07-20
Author: Lead Software Engineer
Governing ADRs: ADR-003 (draft workflow), ADR-004 (weekly caps), ADR-007 (deterministic core), ADR-012 (no privileged bypass), ADR-014 (session lifecycle)
Depends on: M6 (draft runs), Phase-4 M5 (ops.arrangements, ops.weekly_sub_ledger)
---

# M7 Design Note — Arrangement Publish & Ledger

## 1. Purpose

Turn a deterministic **draft** produced by M6 into a **published** arrangement teachers actually see. Publishing is the mutation event: it (a) enforces the weekly substitution cap (ADR-004), (b) writes the immutable `ops.weekly_sub_ledger` rows, (c) transitions `ops.arrangements` from `draft`/`scheduled` to `published`, and (d) supersedes any prior published arrangement for the same `(session_id, orgunit_id, arrangement_date)`.

Scheduling (delayed publish) and unpublishing (supersede-with-rollback) are included; notification delivery is M9. Cron-driven scheduled publish execution is M8.

## 2. Non-Goals

- Notification delivery / PDF export (M9).
- Cron trigger for `scheduled_publish_at` firing (M8 — this milestone only sets the timestamp and transitions state).
- Editing published arrangements in-place — replacements always create a new arrangement and supersede.
- Changing the M6 engine or draft persistence contract.

## 3. State Machine

```
draft ──(schedule)──► scheduled ──(publish)──► published
  └──(publish now)──────────────────────────►  published
                                                  │
                                                  ▼
                                              superseded  ◄── new publish for same (session,orgunit,date)
```

Guards, all enforced inside SECURITY DEFINER RPCs:

- **draft → scheduled**: `scheduled_publish_at` must be strictly in the future.
- **draft|scheduled → published**: session state ∈ {`active`, `closing`}; input snapshot hash on the run must still match the current canonical snapshot (ADR-007 replay guard) — else `ARRANGEMENT_STALE_INPUT`.
- **published → superseded**: only via a *new* publish path; direct writes rejected.

## 4. Weekly Cap Enforcement (ADR-004)

Cap `N` (default **6**) applies per `(session_id, teacher_person_id, week_start)` where `week_start` = ISO Monday of `arrangement_date`. Enforcement is transactional inside `ops.publish_arrangement_run`:

1. Aggregate proposed increments from the run's `assignments`.
2. Sum existing ledger rows for the same week.
3. If any teacher would exceed `N`, abort with `ARRANGEMENT_CAP_EXCEEDED` and return the violating rows.
4. Otherwise insert one `ops.weekly_sub_ledger` row per assigned period, keyed on `(arrangement_id, teacher_person_id, period)` — uniqueness makes double-publish idempotent.

Cap is a parameter of the RPC (service passes `6` by default; a future ADR may make it tenant-configurable). This keeps the number policy in one code path.

## 5. Supersede

When publishing arrangement B for the same `(session,orgunit,date)` as a currently `published` arrangement A:

- Mark A: `status='superseded'`, `superseded_at=now()`, `superseded_by=B.id`.
- Ledger rows for A remain (audit trail) but are **excluded** from cap sums via a `NOT superseded` filter on the ledger's parent arrangement join.

Rationale: ledger integrity preserved for historical questions ("who covered on 12 Aug?") while active caps only see live commitments.

## 6. Endpoints

| Endpoint | Method | Capability | Purpose |
|---|---|---|---|
| `/functions/v1/arrangement-publish` | POST | `arrangement.publish` | Publish a run's draft rows now. Enforces cap, writes ledger, supersedes prior. |
| `/functions/v1/arrangement-schedule` | POST | `arrangement.schedule` | Set `scheduled_publish_at`, transition draft→scheduled. |
| `/functions/v1/arrangement-unschedule` | POST | `arrangement.schedule` | Cancel a scheduled publish (scheduled→draft). |
| `/functions/v1/arrangement-cap-preview` | POST | `arrangement.draft.read` | Dry-run cap check for a run; no writes. |

All are thin controllers; only the first three mutate.

## 7. Persistence (additive migration)

```sql
-- Capability keys
INSERT INTO platform.role_capabilities(role_key, capability_key) VALUES
  ('tenant_admin',     'arrangement.publish'),
  ('platform_operator','arrangement.publish'),
  ('tenant_admin',     'arrangement.schedule'),
  ('platform_operator','arrangement.schedule')
ON CONFLICT DO NOTHING;

-- Uniqueness for idempotent ledger writes
CREATE UNIQUE INDEX IF NOT EXISTS ux_weekly_sub_ledger_dedupe
  ON ops.weekly_sub_ledger(arrangement_id, teacher_person_id, period);

-- SECURITY DEFINER RPCs
ops.publish_arrangement_run(run_id uuid, weekly_cap int, actor uuid)
  RETURNS jsonb   -- { arrangement_ids[], superseded_ids[], ledger_rows_inserted }
ops.schedule_arrangement_run(run_id uuid, publish_at timestamptz, actor uuid)
  RETURNS jsonb
ops.unschedule_arrangement_run(run_id uuid, actor uuid) RETURNS jsonb
ops.preview_arrangement_cap(run_id uuid, weekly_cap int) RETURNS jsonb
```

Reproducibility guard inside `publish_arrangement_run`: recompute `input_hash` from the current canonical snapshot (via the same projection helper the service used at generation) and compare against `arrangement_runs.input_hash`. Mismatch → `ARRANGEMENT_STALE_INPUT`.

Because canonical re-projection lives in TypeScript (service layer), the M7 RPC accepts a caller-computed `current_input_hash` parameter; the RPC compares it to the stored hash and rejects on mismatch. The service is responsible for computing it under caller RLS *before* invoking the RPC. This preserves ADR-012 (no privileged read bypass for snapshot construction) while keeping the mutation atomic.

## 8. Read Surface

```sql
CREATE OR REPLACE VIEW api_read.v_weekly_sub_count
  WITH (security_invoker = true) AS
SELECT l.tenant_id, l.session_id, l.teacher_person_id, l.week_start,
       COUNT(*) FILTER (WHERE a.status <> 'superseded') AS count_live,
       COUNT(*)                                          AS count_total
FROM ops.weekly_sub_ledger l
JOIN ops.arrangements a ON a.id = l.arrangement_id
GROUP BY 1,2,3,4;
```

## 9. Error Contracts

| Code | HTTP | Meaning |
|---|---|---|
| `ARRANGEMENT_RUN_NOT_PUBLISHABLE` | 409 | Run has no draft rows, or run status ≠ ok. |
| `ARRANGEMENT_STALE_INPUT` | 409 | Canonical snapshot changed since generation. |
| `ARRANGEMENT_CAP_EXCEEDED` | 409 | One or more teachers would exceed weekly cap; violations attached. |
| `ARRANGEMENT_SCHEDULE_IN_PAST` | 400 | `scheduled_publish_at` ≤ now(). |
| `ARRANGEMENT_NOT_SCHEDULABLE` | 409 | Arrangement is already published/superseded. |

## 10. Audit

- `arrangement.publish` — `{ run_id, arrangement_ids[], superseded_ids[], ledger_rows, cap }`.
- `arrangement.schedule` / `arrangement.unschedule` — `{ run_id, publish_at }`.
- `arrangement.cap_preview` — sensitive-read audit.

## 11. Testing

- Unit: cap arithmetic, week_start derivation, supersede selection.
- Contract: three write endpoints under a non-privileged role (401/403), stale-hash rejection, idempotent re-publish.
- Integration: publish → ledger rows → cap violation on second publish for same teacher/week.

## 12. Deliverables

- [x] Additive migration (capabilities, index, four RPCs, view).
- [x] `_shared/arrangement/publish-service.ts` (impure orchestration).
- [x] Four Edge Functions.
- [x] Docs: API Ownership Matrix v1.6, errors.md +5, `docs/v2/api/arrangement-publish.md`.
- [x] `docs/v2/M7_DELIVERY_REPORT.md`.
