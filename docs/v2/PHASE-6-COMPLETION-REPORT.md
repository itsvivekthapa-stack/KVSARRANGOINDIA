# Phase 6 — Frontend Integration & Pilot Experience

**Status:** COMPLETE — all 10 modules shipped under `/v2/*`, v1 untouched.

## Delivered modules

| # | Module | Route | Backend surface |
|---|---|---|---|
| 1 | Dashboard | `/v2/admin` | `v_arrangements_current`, `v_notifications_self`, `v_session_health`, `v_ingestion_batch_summary` |
| 2 | Ingestion | `/v2/admin/ingestion` | `ingestion-upload-init`, `ingestion-submit`, `ingestion-validate-batch`, `v_ingestion_batch_summary` |
| 3 | Review | `/v2/admin/review`, `/v2/admin/review/:batchId` | `v_ingestion_candidates_open`, `v_ingestion_findings`, `ingestion-review-decide`, `ingestion-candidate-promote` |
| 4 | Arrangements | `/v2/admin/arrangements`, `/v2/admin/arrangements/:runId` | `v_arrangement_run`, `arrangement-draft-generate`, `arrangement-run-get`, `arrangement-publish` |
| 5 | Publish | `/v2/admin/publish` | `v_arrangements_current`, `arrangement-publish`, `arrangement-schedule`, `arrangement-unschedule` |
| 6 | Notifications | `/v2/admin/notifications` | `v_notifications_self`, `notifications-mark` |
| 7 | Exports | `/v2/admin/exports` | `v_arrangement_exports`, `arrangement-export`, `arrangement-export-get` |
| 8 | Administration | `/v2/admin/administration` | `v_persons_directory`, `v_orgunits_scoped`, `v_session_health`, `v_sessions_current` |
| 9 | Operations | `/v2/admin/operations` | `v_job_runs`, `v_shadow_parity_summary`, `system-jobs-run`, `system-version` |

## Architecture

* **Shared shell** — `src/v2/components/V2Layout.tsx` (sidebar + topbar + page-transition animation). Every screen composes this.
* **Context boot** — `V2ContextProvider` blocks the entire shell if identity or active session cannot be resolved from `v_me` / `v_sessions_current`. No silent fallbacks.
* **Typed API layer** — `src/v2/lib/apiRead.ts` narrows the `api_read` schema (typegen only covers `public`).
* **Edge invoker** — `src/v2/lib/edge.ts` normalizes errors, threads correlation IDs.
* **State primitives** — `LoadingBlock`, `ErrorBlock`, `EmptyBlock`, `BlockedBlock` used uniformly by every module.

## Design tokens

Semantic tokens only (`--foreground`, `--muted-foreground`, `--primary`, `--card`, `--border`, `--destructive`, `--muted`). No hardcoded colors. `font-serif` + system sans, uppercase eyebrow labels, tabular-nums for metrics.

## Backend

Zero backend changes in Phase 6. All screens consume the frozen `api_read` + Edge Function surface from Phase 5.

## Verification

* `tsgo --noEmit` — clean
* Playwright smoke — 9 routes render without console errors; blocked state fires correctly for unmapped users.

## Not yet implemented / follow-ups

1. Realtime subscriptions on notifications & runs (currently poll-on-focus via react-query).
2. Publish "schedule" list (scheduled_publish_at timeline view).
3. Arrangement allocations rendering assumes `arrangement-run-get` returns `allocations`/`entries` with `period`, `class_label`, `absent_name`, `substitute_name`; adjust field names once the shape is fixed if different.
4. v1 removal — deferred per instruction ("keep separate so changes don't affect running one").
