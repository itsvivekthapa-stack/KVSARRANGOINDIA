# Arrangement Publish API — M7

All endpoints require Bearer JWT and the noted capability.

## POST /functions/v1/arrangement-publish

Publishes every draft/scheduled row belonging to a run.

Request:
```json
{ "run_id": "uuid", "weekly_cap": 6 }
```
`weekly_cap` optional; defaults to 6.

Response:
```json
{
  "run_id": "uuid",
  "result": {
    "arrangement_ids": ["uuid"],
    "superseded_ids": ["uuid"],
    "ledger_rows_inserted": 12
  }
}
```

Errors: `ARRANGEMENT_RUN_NOT_FOUND` · `ARRANGEMENT_RUN_NOT_PUBLISHABLE` · `ARRANGEMENT_STALE_INPUT` (409, canonical inputs changed since generation — regenerate) · `ARRANGEMENT_SESSION_NOT_MUTABLE` · `ARRANGEMENT_CAP_EXCEEDED` (409, `details.violations` lists teachers over cap).

Idempotent: republishing the same run re-runs the guards; ledger writes deduplicate on `(arrangement_id, teacher_person_id, period)`.

## POST /functions/v1/arrangement-schedule

Request:
```json
{ "run_id": "uuid", "publish_at": "2026-08-01T02:30:00Z" }
```
`publish_at` must be strictly in the future.

Errors: `ARRANGEMENT_SCHEDULE_IN_PAST` · `ARRANGEMENT_NOT_SCHEDULABLE`.

## POST /functions/v1/arrangement-unschedule

Reverts scheduled → draft. Request: `{ "run_id": "uuid" }`.

## POST /functions/v1/arrangement-cap-preview

Dry-run cap check. Same shape as publish; no writes.

Response `result.rows[]` = per-teacher `{ proposed, existing, total, over_cap }`.

## Read view

`GET /rest/v1/v_weekly_sub_count` — per `(tenant, session, teacher, week_start)` with `count_live` (excludes superseded) and `count_total`. RLS-scoped.

## Audit events

- `arrangement.publish` — action `update`, payload `{ run_id, cap, result }`.
- `arrangement.schedule` / `arrangement.unschedule` — action `update`.
- `arrangement.cap_preview` — action `read_sensitive`.
