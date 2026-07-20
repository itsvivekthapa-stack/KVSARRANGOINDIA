---
Status: Runbook (M11)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# Chaos Drill Catalogue

Each drill runs at least once in dev before pilot cutover. Results are captured under `docs/v2/evidence/chaos_<date>_<drill>.md` and referenced from the Production Readiness Report.

## D1 — Postgres primary restart

**Hypothesis.** Edge Functions recover automatically within one Supabase-managed failover window; audit sequence remains monotonic.

**Recipe.** Trigger a managed Supabase restart during a running Morning Peak workload.

**Pass criteria.**
- ≤ 90 s of elevated errors, no 5xx bursts after recovery.
- `audit.next_sequence()` shows no rollback (checked via `select max(seq) from audit.events` before/after).
- No orphan rows in `ops.arrangement_runs` (spot-check by run id).

## D2 — AI provider outage

**Hypothesis.** `ingestion-submit` fails closed with `INGESTION_PROVIDER_UNAVAILABLE`; no partial writes to `ingestion.candidates`; the retry policy in `_shared/ingestion/lovable-gateway-adapter.ts` respects the ADR-017 backoff.

**Recipe.** Point the gateway adapter at an invalid endpoint for 5 min; drive a burst of 20 uploads.

**Pass criteria.**
- 100 % of submits return the expected error code.
- Zero rows in `ingestion.candidates` for those correlation ids.
- Latency to error < 12 s (matches SLO).

## D3 — Storage 5xx spike

**Hypothesis.** `arrangement-export` fails with `EXPORT_STORAGE_FAILURE` and does NOT insert a `arrangement_exports` row (all-or-nothing).

**Recipe.** Rotate the storage bucket to a non-existent name in the export service for one run, then restore.

**Pass criteria.**
- Zero orphaned `arrangement_exports` rows.
- No signed URLs returned for failing runs.

## D4 — pg_cron pause

**Hypothesis.** Pausing cron does not break foreground writes; jobs catch up within one interval after resume; the advisory-lock idempotency in `_shared` prevents double-processing.

**Recipe.** `SELECT cron.unschedule(...)` all M8 jobs for 30 min, then re-register.

**Pass criteria.**
- `ops.job_publish_due_arrangements()` catches up to due arrangements on first tick post-resume.
- No duplicate publishes (verified by `arrangements.published_at` uniqueness per run).

## D5 — RLS regression canary

**Hypothesis.** The deployment verification checklist (Phase-4 §9) fails loudly if a policy is inadvertently loosened.

**Recipe.** Temporarily add a permissive test policy on `ops.arrangement_runs` (`USING (true)`), run the checklist under a genuine non-privileged JWT, then revert.

**Pass criteria.**
- Checklist detects cross-tenant read within the same run.
- Revert restores baseline; re-run passes.
