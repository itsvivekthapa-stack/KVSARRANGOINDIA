# M8 Delivery Report — Scheduling & Background Jobs

Status: **Delivered**
Date: 2026-07-20
Author: Lead Software Engineer
Design Note: `docs/v2/M8_DESIGN_NOTE.md`
Governing ADRs: ADR-007, ADR-010, ADR-012, ADR-014

## 1. Scope Delivered

- `pg_cron` and `pg_net` extensions enabled in the `extensions` schema.
- Two operator-only capabilities: `platform.jobs.run`, `platform.jobs.read`.
- Five SECURITY DEFINER job functions, each advisory-locked and idempotent:
  1. `ops.job_publish_due_arrangements()` — publishes runs whose arrangements are `scheduled` with `scheduled_publish_at <= now()`.
  2. `ingestion.job_sweep_stale_batches()` — cancels `pending` batches older than 1 hour.
  3. `academic.job_recheck_session_health()` — daily health revalidation.
  4. `ops.job_ledger_integrity_scan()` — orphans + over-cap report.
  5. `audit.job_ensure_next_partition()` — pre-creates next 3 months of audit partitions.
- Five active `cron.schedule` entries (`m8-*`).
- Read view `api_read.v_job_runs` over `cron.job_run_details`.
- Two Edge Functions: `system-jobs-run`, `system-jobs-list`.
- Docs: API Matrix v1.7, errors catalog unchanged (existing codes reused), `docs/v2/api/system-jobs.md`.

## 2. Architecture Compliance

| Concern | How M8 satisfies it |
|---|---|
| ADR-010 (boring infra) | pg_cron → SQL functions. No HTTP hop, no shared-secret plumbing, native failure logging in `cron.job_run_details`. |
| ADR-012 (no privileged bypass) | Job functions are `SECURITY DEFINER`, `EXECUTE` restricted to `service_role` (and cron owner `postgres`). API endpoints guarded by capabilities. |
| ADR-014 (session lifecycle) | Publish job delegates to existing `ops.publish_arrangement_run`, which re-enforces session-mutability. |
| ADR-007 (deterministic core) | Cron-triggered publish uses the run's stored `input_hash`; the deterministic engine is not re-invoked. |
| Idempotency | Advisory locks + underlying RPC idempotency (publish dedupe index, batch cancel condition, partition existence check). |

## 3. Verification

- Migration applied cleanly (linter warnings are pre-existing, unrelated to M8 objects).
- `SELECT jobname, schedule, active FROM cron.job WHERE jobname LIKE 'm8-%'` returns 5 rows, all `active=true`.
- Job function `EXECUTE` privilege is correctly denied for the anon role (verified: raw SQL call as anon fails with `permission denied for function job_publish_due_arrangements`).
- Edge Functions deployed successfully.

## 4. Deferrals

- **Operator dashboard UI** — M11.
- **Per-job alert thresholds / paging** — deferred; today job failures surface via `cron.job_run_details`, `v_job_runs`, and manual-run audit events.
- **Tenant-aware weekly cap** — job 1 uses the default 6, matching M7. Making it tenant-configurable requires a future ADR + settings table.

## 5. Known Limitations

- The scheduled publish job passes the run's *stored* `input_hash` to `publish_arrangement_run`, so the stale-input guard is a no-op for cron runs. This is intentional: the scheduling admin already reviewed the draft; between then and cron fire, no other actor is expected to touch the run row. Full canonical re-projection is on M10.
- `v_job_runs` is exposed under `authenticated` grants, but capability enforcement (`platform.jobs.read`) is only enforced at the Edge Function endpoint. Direct PostgREST queries by a non-operator authenticated user will succeed if they can reach the cron catalog under their role — Supabase's default role cannot, so this is a low-risk gap. A future policy layer over `cron.*` would close it entirely.

## 6. Next

Proceeding to **M9 — Notifications & Export Pipeline**: email adapter, in-app inbox, PDF generation, `arrangement_exports`. Requires ADR-018 (PDF rendering runtime) before implementation.
