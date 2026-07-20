---
Status: Approved (auto — governed by existing ADRs)
Version: 1.0
Milestone: M8 — Scheduling & Background Jobs
Date: 2026-07-20
Author: Lead Software Engineer
Governing ADRs: ADR-007 (deterministic core), ADR-010 (boring infra), ADR-012 (no privileged bypass), ADR-014 (session lifecycle)
Depends on: M1–M7 (all prior phase-5 milestones)
---

# M8 Design Note — Scheduling & Background Jobs

## 1. Purpose

Operationalise the platform with five recurring jobs that run without human involvement. Each job is (a) **idempotent**, (b) **auditable** through the same append-only audit backbone, and (c) **executable in isolation** (no cross-job state).

## 2. Non-Goals

- No new business rules — every job invokes existing RPCs.
- No user-facing UI in this milestone (M11 will add operator dashboards).
- No Deno/Edge scheduling — cron runs entirely inside Postgres.

## 3. Execution Model

**Decision: pg_cron → SQL functions, not pg_cron → HTTP.**

Reasoning:
- No shared-secret plumbing (ADR-012: cron cannot mint JWTs, and a static bearer through `pg_net` is a standing privileged-bypass risk).
- No HTTP hop latency; no cold starts; failures land in `cron.job_run_details` with a stack trace.
- The privileged write path is already `SECURITY DEFINER` RPCs; the cron owner (`postgres`) invokes them exactly as an Edge Function's service role would.
- Boring infrastructure (ADR-010).

An Edge Function wrapper is still exposed for on-demand operator triggering (`GET /functions/v1/system-jobs-run?job=<key>`), gated by capability `platform.jobs.run`.

## 4. The Five Jobs

| Key | Schedule | Function | Purpose |
|---|---|---|---|
| `publish-due-arrangements` | `* * * * *` (every minute) | `ops.job_publish_due_arrangements()` | Publish any run whose arrangements are `scheduled` with `scheduled_publish_at <= now()`. Delegates to `ops.publish_arrangement_run` per run. |
| `ingestion-sweep-stale` | `*/15 * * * *` | `ingestion.job_sweep_stale_batches()` | Cancel `pending` batches older than 1 hour (provider stall). Uses `ingestion.cancel_batch`. |
| `session-health-recheck` | `0 2 * * *` (02:00 UTC daily) | `academic.job_recheck_session_health()` | Re-runs `academic.validate_session_health` on every `active`/`closing` session; audits the outcome. |
| `ledger-integrity-scan` | `15 2 * * *` | `ops.job_ledger_integrity_scan()` | Reports orphan ledger rows (arrangement missing / superseded without correction) and per-week over-cap teachers into the audit stream. Read-only. |
| `audit-partition-ensure` | `0 3 1 * *` (monthly) | `audit.job_ensure_next_partition()` | Creates the next two months' partitions on `audit.events` if not already present. Prevents insert failures at month boundaries. |

## 5. Idempotency & Isolation

- Each job function uses `pg_try_advisory_lock(hashtext('m8-<key>'))` to guarantee at most one concurrent execution. If the lock is held, the run is a no-op and audits `job.skipped_concurrent`.
- All state changes go through existing SECURITY DEFINER RPCs whose idempotency properties were verified in earlier milestones (publish dedupe index, cancel is idempotent on `(batch,pending)`, health-check is stateless).
- Each job returns a `jsonb` summary and inserts one `audit.events` row via `audit.record_event` with `event_type='job.<key>.run'` and a job-scoped correlation id (`gen_random_uuid()`).

## 6. Failure Semantics

- Any exception inside a job aborts the transaction, is logged to `cron.job_run_details`, and emits a `job.<key>.failed` audit event (via a `BEGIN/EXCEPTION` block that re-raises after audit). Cron retries on the next tick — no back-off; a persistently-failing job is visible operationally in both audit and `cron.job_run_details`.

## 7. Observability

- `api_read.v_job_runs` — projection of `cron.job_run_details` joined with the audit event when present, scoped for platform operators only (`platform.jobs.read` capability).
- Emits standard fields: `job_key, started_at, finished_at, status, correlation_id, summary`.

## 8. Endpoints

| Endpoint | Method | Capability | Purpose |
|---|---|---|---|
| `/functions/v1/system-jobs-run` | POST | `platform.jobs.run` | On-demand execution of a named job (calls the same SQL function cron does). |
| `/functions/v1/system-jobs-list` | GET | `platform.jobs.read` | Return `v_job_runs` (last 200 rows). |

## 9. Persistence (additive migration)

- Two capabilities: `platform.jobs.run`, `platform.jobs.read` (granted to `platform_operator` only — deliberately not tenant-scoped).
- Five job functions in their owning schemas.
- View `api_read.v_job_runs`.
- Grants: `EXECUTE` on each job function restricted to `postgres` and `service_role`. Cron owner is `postgres` by default.

## 10. Cron Schedules

Inserted via `supabase--insert` (data, not schema) using `cron.schedule('m8-<key>', '<cron-expr>', 'SELECT <schema>.<func>();')`. Idempotent unschedule-then-schedule pattern per key.

## 11. Testing

- Unit: each job function invoked with fixture rows — verify idempotency (call twice → same effect), advisory-lock skip path, audit emission.
- Contract: `system-jobs-run` denies without capability, requires POST, and returns the SQL function's jsonb summary.
- Integration under a non-privileged role: only `platform_operator` may hit the endpoints.

## 12. Deliverables

- [x] Migration (capabilities, five job functions, view, grants).
- [x] Cron schedules (data insert).
- [x] Two Edge Functions.
- [x] `docs/v2/api/system-jobs.md`, matrix v1.7, errors +2 codes.
- [x] `docs/v2/M8_DELIVERY_REPORT.md`.
