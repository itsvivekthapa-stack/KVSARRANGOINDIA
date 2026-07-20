# System Jobs API — M8

Operator-only endpoints for on-demand job execution and history.

## POST /functions/v1/system-jobs-run

Capability: `platform.jobs.run`

Request:
```json
{ "job": "publish-due-arrangements" }
```

Valid `job` values (same keys as cron entries):
- `publish-due-arrangements` — every minute
- `ingestion-sweep-stale` — every 15 minutes
- `session-health-recheck` — daily 02:00 UTC
- `ledger-integrity-scan` — daily 02:15 UTC
- `audit-partition-ensure` — monthly 03:00 day-1

Response: `{ "job": "<key>", "result": <jsonb-summary> }`.

Each job returns `{ status: "ok" | "skipped_concurrent", ... }`. `skipped_concurrent` means an identical run held the advisory lock — retry safe.

Errors: `INVALID_INPUT` (unknown job), `INTERNAL` (SQL failure — check `cron.job_run_details`).

## GET /functions/v1/system-jobs-list

Capability: `platform.jobs.read`. Returns the 200 most recent rows of `api_read.v_job_runs`: `{ jobid, job_key, start_time, end_time, status, return_message }`.

## Read view

`GET /rest/v1/v_job_runs` — same shape; RLS delegates to Postgres cron catalog access (operator-only via API capability at the Edge Function layer).

## Idempotency

Every job takes `pg_try_advisory_lock(hashtext('m8-<key>'))`. Overlapping cron ticks and manual invocations are safe: the second caller returns immediately with `skipped_concurrent`.

## Audit

- Cron runs are recorded in `cron.job_run_details` (Postgres native).
- Manual runs additionally emit an `audit.events` row with `event_type='job.<key>.manual_run'`.
