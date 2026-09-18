---
Status: Updated (M10)
Version: 1.6
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---


# API Ownership Matrix

Canonical registry of every externally callable endpoint in the KVS ARRANGO v2 backend. Every new endpoint added by a later milestone MUST be appended here in the same PR that introduces it. Reviewers reject changes that omit the matrix update.

## Classification

- **PostgREST Read API** — auto-generated REST over `api_read.*` views. Read-only. Views are `security_invoker=true` (non-SECURITY-DEFINER) so base-table RLS applies to the caller. Function-backed views wrap SECURITY DEFINER resolvers where required.
- **Edge Function Command API** — state-changing HTTP endpoint under `/functions/v1/*`. Wrapped by `withContext` (M1) and audited.
- **PostgREST RPC** — direct RPC over a whitelisted SECURITY DEFINER function.
- **Internal-only Service** — invoked by scheduled jobs or other Edge Functions; never reachable from the client.

## Matrix

| Endpoint | Class | Purpose | Auth | Authorization Model | RLS Dependency | Expected Caller | Introduced |
|---|---|---|---|---|---|---|---|
| `GET /functions/v1/system-version` | Edge Function Command API | Return API/schema version + minimal caller context; reference endpoint proving the auth pipeline. | Required (Bearer JWT) | `withContext` resolves canonical identity; no capability required. | Uses `platform.resolve_request_context` (SECURITY DEFINER, tenant-pinned). | Admin UI, health probes, ops tooling. | M1 |
| `platform.resolve_request_context(uuid)` | Internal-only Service | Resolve caller's canonical context. | N/A (invoked with service role) | Tenant-pinned by `identity.identities.auth_user_id` lookup; input is caller's auth UID only. | SECURITY DEFINER read-only; EXECUTE granted to `authenticated`, `service_role`. | `ContextService` only. | M1 |
| `GET /rest/v1/v_me` | PostgREST Read API | Caller identity, tenant, active session, roles, orgunit scope. Single-row. | Required (Bearer JWT) | Function-backed view over `platform.resolve_request_context(auth.uid())`. | Resolver is tenant-pinned. | Admin UI bootstrap, student view bootstrap. | M2 |
| `GET /rest/v1/v_sessions_current` | PostgREST Read API | Active + closing academic sessions in caller's tenant. | Required (Bearer JWT) | `security_invoker` view; RLS on `academic.sessions`. | Yes. | Session picker, dashboards. | M2 |
| `GET /rest/v1/v_orgunits_scoped` | PostgREST Read API | Orgunit subtree visible to caller (ltree as text). | Required (Bearer JWT) | `security_invoker` view; RLS on `tenancy.orgunits`. | Yes. | Org navigators, filters. | M2 |
| `GET /rest/v1/v_persons_directory` | PostgREST Read API | Active persons in caller's orgunit scope (display fields only). | Required (Bearer JWT) | `security_invoker` view; RLS on `identity.persons`. | Yes. | Directory, pickers. | M2 |
| `GET /rest/v1/v_arrangements_current` | PostgREST Read API | Currently-effective published arrangements. | Required (Bearer JWT) | `security_invoker` view; RLS on `ops.arrangements`. | Yes. | Teacher/student views, dashboards. | M2 |
| `GET /rest/v1/v_arrangements_own_drafts` | PostgREST Read API | Draft arrangements authored by the caller. | Required (Bearer JWT) | View filters on `uploaded_by = caller.person_id`; RLS also applies. | Yes. | Admin drafting UI. | M2 |
| `GET /rest/v1/v_weekly_ledger` | PostgREST Read API | Per-teacher weekly substitution ledger. | Required (Bearer JWT) | `security_invoker` view; RLS on `ops.weekly_sub_ledger`. | Yes. | Load balancing, reports. | M2 |
| `GET /rest/v1/v_ingestion_candidates_open` | PostgREST Read API | Ingestion candidates awaiting review (list projection; payload omitted). | Required (Bearer JWT) | `security_invoker` view; RLS on `ingestion.candidates`. | Yes. | Review queue UI (M4+). | M2 |
| `GET /rest/v1/v_session_health` | PostgREST Read API | Health check snapshot for caller's active session. | Required (Bearer JWT) | Function-backed via `academic.validate_session_health(session_id)` with session id from resolver. | Resolver + function policies. | Admin dashboards, rollover pre-flight. | M2 |
| `GET\|POST /functions/v1/session-health` | Edge Function Command API | Pre-flight health check for a given session. Audited `read_sensitive`. | Required (Bearer JWT) | `withContext`; no capability required; server-side tenant-scoped session lookup. | RLS on `academic.sessions`; `validate_session_health` invoked via user client. | Admin UI, rollover wizard, ops. | M3 |
| `POST /functions/v1/session-rollover-begin` | Edge Function Command API | Create draft successor session for a source session (ADR-014 A2). Idempotent. | Required (Bearer JWT) | Capability `session.rollover.execute` (Primary Administrator / Platform Operator). RPC re-checks admin role. | Yes — source session must be visible under caller RLS. | Rollover wizard. | M3 |
| `POST /functions/v1/session-rollover-finalize` | Edge Function Command API | Activate draft successor, archive source. Irreversible. | Required (Bearer JWT) | Capability `session.rollover.execute`. RPC re-checks admin role. | Yes. | Rollover wizard. | M3 |
| `POST /functions/v1/session-rollover-rollback` | Edge Function Command API | Rollback draft successor while not yet finalized (ADR-014 A1). | Required (Bearer JWT) | Capability `session.rollover.rollback` (narrower audience). RPC re-checks admin role. | Yes. | Rollover wizard. | M3 |
| `audit.record_event(...)` | Internal-only Service | Append-only audit write path used by Edge Functions. Assigns monotonic per-tenant/month sequence. | N/A (invoked from Edge Function context) | SECURITY DEFINER; EXECUTE granted to `authenticated`, `service_role`. | Bypasses table RLS by design (append-only). | `AuditService` only. | M3 |
| `POST /functions/v1/ingestion-upload-init` | Edge Function Command API | Mint signed upload target + immutable `ingestion_request_id`. Audited `create`. | Required (Bearer JWT) | Capability `ingestion.artifact.upload`. | Signed URL scoped to `ingestion` bucket. | Admin upload UI. | M4 |
| `POST /functions/v1/ingestion-submit` | Edge Function Command API | Dispatch artifact through `IngestionProvider` adapter, persist candidates, record outcome. Idempotent on `ingestion_request_id`. | Required (Bearer JWT) | Capability `ingestion.artifact.submit`. | `ingestion.begin_batch`, `record_candidate`, `mark_batch_outcome` SECURITY DEFINER. | Admin upload UI. | M4 |
| `GET /functions/v1/ingestion-candidate-get` | Edge Function Command API | Tenant-scoped single-candidate read. | Required (Bearer JWT) | Capability `ingestion.candidate.read`; user-client read enforces RLS. | RLS on `ingestion.candidates`. | Review UI. | M4 |
| `POST /functions/v1/ingestion-cancel` | Edge Function Command API | Cancel a pending batch (pending → rejected). Audited. | Required (Bearer JWT) | Capability `ingestion.artifact.submit`. | `ingestion.cancel_batch` SECURITY DEFINER. | Admin upload UI. | M4 |
| `ingestion.begin_batch(...)` | Internal-only Service | Idempotent batch intake. Returns `(batch_id, duplicate)`. | N/A | SECURITY DEFINER; EXECUTE `authenticated`, `service_role`. | Bypasses table RLS for write; caller tenant supplied. | Ingestion service only. | M4 |
| `ingestion.record_candidate(...)` | Internal-only Service | Insert candidate into a pending batch, inheriting tenant/orgunit/session/version from the batch. | N/A | SECURITY DEFINER; EXECUTE `authenticated`, `service_role`. | Bypasses table RLS for write. | Ingestion service only. | M4 |
| `ingestion.mark_batch_outcome(...)` | Internal-only Service | Record adapter outcome, raw response ref, latency. | N/A | SECURITY DEFINER; EXECUTE `authenticated`, `service_role`. | Bypasses table RLS for write. | Ingestion service only. | M4 |
| `ingestion.cancel_batch(...)` | Internal-only Service | Cancel a pending batch (pending → rejected, outcome='cancelled'). Tenant-scoped. | N/A | SECURITY DEFINER; EXECUTE `authenticated`, `service_role`. | Tenant match enforced inside function. | Ingestion service only. | M4 |
| `POST /functions/v1/ingestion-validate-batch` | Edge Function Command API | Run deterministic validation gate over a batch; insert findings; transition candidates to validated/invalid. Idempotent. | Required (Bearer JWT) | Capability `ingestion.batch.validate`. | `ingestion.record_findings_batch` SECURITY DEFINER. | Review UI. | M5 |
| `POST /functions/v1/ingestion-review-decide` | Edge Function Command API | Record immutable per-candidate decision (accepted/rejected/corrected). One decision per candidate. | Required (Bearer JWT) | Capability `ingestion.candidate.review`. | Insert on `ingestion.review_actions`; DB triggers enforce ADR-013 preconditions. | Review UI. | M5 |
| `POST /functions/v1/ingestion-candidate-promote` | Edge Function Command API | Promote an accepted candidate to canonical via type-dispatched promoter. Idempotent on candidate id. | Required (Bearer JWT) | Capability `ingestion.candidate.promote`. | `ingestion.promote_candidate` SECURITY DEFINER. | Review UI. | M5 |
| `GET /functions/v1/ingestion-batch-summary` | Edge Function Command API | Per-batch state + finding aggregates. | Required (Bearer JWT) | Capability `ingestion.candidate.read`. | `api_read.v_ingestion_batch_summary` (RLS). | Review UI header. | M5 |
| `GET /rest/v1/v_ingestion_findings` | PostgREST Read API | Per-candidate validation findings (RLS-scoped). | Required (Bearer JWT) | `security_invoker` view; RLS on `ingestion.validation_findings`. | Yes. | Review UI. | M5 |
| `GET /rest/v1/v_ingestion_batch_summary` | PostgREST Read API | Per-batch state and finding aggregates (RLS-scoped). | Required (Bearer JWT) | `security_invoker` view; RLS on `ingestion.*`. | Yes. | Review UI. | M5 |
| `ingestion.record_findings_batch(uuid, jsonb)` | Internal-only Service | Insert validation findings idempotently; transition candidates to validated/invalid. | N/A | SECURITY DEFINER; EXECUTE `authenticated`, `service_role`. | Bypasses table RLS for write. | Review service only. | M5 |
| `ingestion.promote_candidate(uuid, uuid)` | Internal-only Service | Dispatcher to per-type canonical promoters; records `ingestion.promotions`; marks candidate superseded. Idempotent. | N/A | SECURITY DEFINER; EXECUTE `authenticated`, `service_role`. | Bypasses RLS for write; session lifecycle enforced inside. | Review service only. | M5 |

Future milestones (M6+) will extend this table with `arrangement.*`, `admin.*`, `notify.*` families.


## Contribution Rules

1. Every new endpoint is added in the same PR that ships it.
2. Every deprecation flips the row to a `Deprecated` sub-table (kept for one release cycle).
3. Any endpoint whose caller is `service_role` must additionally document the audit event type written.
4. Any endpoint that bypasses `withContext` requires an explicit ADR — none are permitted at M1.

## M6 additions (Arrangement Engine)

| Endpoint / Function | Kind | Purpose | Auth | AuthZ | Tenant-scoped | Consumers | Milestone |
|---|---|---|---|---|---|---|---|
| `POST /functions/v1/arrangement-draft-generate` | Edge Function Command API | Snapshot inputs, invoke deterministic engine, persist run + draft. | Required (Bearer JWT) | Capability `arrangement.draft.generate`; RPC re-checks session mutability. | Yes. | Admin arrangement UI. | M6 |
| `GET /functions/v1/arrangement-run-get` | Edge Function Command API | Return a single run with hashes and diagnostics (audited read). | Required (Bearer JWT) | Capability `arrangement.draft.read`. | Yes (RLS). | Admin / debug. | M6 |
| `GET /functions/v1/arrangement-run-list` | Edge Function Command API | Paginated list of runs (audited read). | Required (Bearer JWT) | Capability `arrangement.draft.read`. | Yes (RLS). | Admin. | M6 |
| `GET /rest/v1/v_arrangement_run` | PostgREST Read API | Reproducibility view: hashes, seed, engine_version, diagnostics. | Required (Bearer JWT) | `security_invoker`; RLS on `ops.arrangement_runs`. | Yes. | Admin / debug. | M6 |
| `ops.begin_arrangement_run(...)` | Internal-only Service | Open a run row; re-checks session state. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Tenant derived from session. | Arrangement service only. | M6 |
| `ops.record_arrangement_draft(...)` | Internal-only Service | Persist cells/assignments/hash/diagnostics and draft `ops.arrangements` rows atomically. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Bypasses RLS for write. | Arrangement service only. | M6 |

## M7 additions (Arrangement Publish & Ledger)

| Endpoint / Function | Kind | Purpose | Auth | AuthZ | Tenant-scoped | Consumers | Milestone |
|---|---|---|---|---|---|---|---|
| `POST /functions/v1/arrangement-publish` | Edge Function Command API | Publish draft rows; enforce weekly cap; write ledger; supersede prior. | Required (Bearer JWT) | Capability `arrangement.publish`; RPC re-checks session & snapshot hash. | Yes. | Admin arrangement UI. | M7 |
| `POST /functions/v1/arrangement-schedule` | Edge Function Command API | Set `scheduled_publish_at` (draft→scheduled). | Required (Bearer JWT) | Capability `arrangement.schedule`. | Yes. | Admin. | M7 |
| `POST /functions/v1/arrangement-unschedule` | Edge Function Command API | Cancel scheduled publish (scheduled→draft). | Required (Bearer JWT) | Capability `arrangement.schedule`. | Yes. | Admin. | M7 |
| `POST /functions/v1/arrangement-cap-preview` | Edge Function Command API | Dry-run weekly-cap check. | Required (Bearer JWT) | Capability `arrangement.draft.read`. | Yes. | Admin. | M7 |
| `GET /rest/v1/v_weekly_sub_count` | PostgREST Read API | Weekly per-teacher substitution counts (live vs total). | Required (Bearer JWT) | `security_invoker`; RLS on ledger + arrangements. | Yes. | Admin dashboards. | M7 |
| `ops.publish_arrangement_run(...)` | Internal-only Service | Guards session & snapshot, enforces cap, supersedes, writes ledger. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Tenant derived from run. | Publish service only. | M7 |
| `ops.schedule_arrangement_run(...)` | Internal-only Service | Transitions run's arrangements to `scheduled`. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | Publish service only. | M7 |
| `ops.unschedule_arrangement_run(...)` | Internal-only Service | Reverts `scheduled`→`draft`. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | Publish service only. | M7 |
| `ops.preview_arrangement_cap(...)` | Internal-only Service | Read-only cap-impact projection. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | Publish service only. | M7 |

## M8 additions (Scheduling & Background Jobs)

| Endpoint / Function | Kind | Purpose | Auth | AuthZ | Tenant-scoped | Consumers | Milestone |
|---|---|---|---|---|---|---|---|
| `POST /functions/v1/system-jobs-run` | Edge Function Command API | On-demand execution of a named background job. | Required (Bearer JWT) | Capability `platform.jobs.run` (platform operator only). | No (platform-wide). | Operators. | M8 |
| `GET /functions/v1/system-jobs-list` | Edge Function Command API | Recent job-run history from `cron.job_run_details`. | Required (Bearer JWT) | Capability `platform.jobs.read`. | No. | Operators. | M8 |
| `GET /rest/v1/v_job_runs` | PostgREST Read API | Same projection, direct. | Required (Bearer JWT) | `security_invoker` view over cron catalog. | No. | Operators. | M8 |
| `ops.job_publish_due_arrangements()` | Internal-only Service (cron) | Every minute: publish scheduled arrangements now due. | N/A (cron `postgres` or `service_role`) | SECURITY DEFINER; EXECUTE `service_role` only. | Multi-tenant iteration. | pg_cron `m8-publish-due-arrangements`. | M8 |
| `ingestion.job_sweep_stale_batches()` | Internal-only Service (cron) | Every 15 min: cancel pending batches >1h old. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Multi-tenant. | pg_cron `m8-ingestion-sweep-stale`. | M8 |
| `academic.job_recheck_session_health()` | Internal-only Service (cron) | Daily: re-run `validate_session_health` on active/closing sessions. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Multi-tenant. | pg_cron `m8-session-health-recheck`. | M8 |
| `ops.job_ledger_integrity_scan()` | Internal-only Service (cron) | Daily: report orphan/over-cap ledger rows. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Multi-tenant. | pg_cron `m8-ledger-integrity-scan`. | M8 |
| `audit.job_ensure_next_partition()` | Internal-only Service (cron) | Monthly: pre-create next 3 months of audit partitions. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Platform-wide. | pg_cron `m8-audit-partition-ensure`. | M8 |

## M9 additions (Export & Notifications)

| Endpoint / Function | Kind | Purpose | Auth | AuthZ | Tenant-scoped | Consumers | Milestone |
|---|---|---|---|---|---|---|---|
| `POST /functions/v1/arrangement-export` | Edge Function Command API | Deterministic PDF render + dedupe of a published run. | Required | Capability `arrangement.export`. | Yes. | Admin, notification pipeline. | M9 |
| `POST /functions/v1/arrangement-export-get` | Edge Function Command API | Reissue signed URL for an existing export. | Required | Capability `arrangement.export`. | Yes. | Admin. | M9 |
| `POST /functions/v1/notifications-list` | Edge Function Command API | Caller's in-app inbox. | Required | Capability `notification.read.self`. | Yes. | All authenticated users. | M9 |
| `POST /functions/v1/notifications-mark` | Edge Function Command API | Mark a notification read/unread/dismissed. | Required | Capability `notification.read.self`; RLS enforces ownership. | Yes. | All users. | M9 |
| `ops.record_export(...)` | Internal-only Service | Insert into append-only `arrangement_exports`. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | Export service only. | M9 |
| `ops.enqueue_notification(...)` | Internal-only Service | Insert into `notifications`. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | Publish/export service only. | M9 |

## M10 additions (Shadow Mode & Cutover)

| Endpoint / Function | Kind | Purpose | Auth | AuthZ | Tenant-scoped | Consumers | Milestone |
|---|---|---|---|---|---|---|---|
| `POST /functions/v1/shadow-run-record` | Edge Function Command API | Record daily v1↔v2 parity comparison. | Required | Capability `shadow.record`. | Yes. | Pilot harness. | M10 |
| `POST /functions/v1/shadow-divergence-classify` | Edge Function Command API | Tag a divergence as v2_bug / v1_bug / ambiguity. | Required | Capability `shadow.classify`. | Yes. | Pilot engineers. | M10 |
| `POST /functions/v1/shadow-summary` | Edge Function Command API | Parity rollup + live gate evaluation. | Required | Capability `shadow.read`. | Yes. | Dashboards. | M10 |
| `POST /functions/v1/readiness-update` | Edge Function Command API | Upsert an operational readiness checklist item. | Required | Capability `readiness.update`. | Yes. | Operators, Primary Administrator. | M10 |
| `POST /functions/v1/cutover-execute` | Edge Function Command API | Evaluate all six ADR-019 gates and write the immutable cutover record. | Required | Capability `cutover.execute`. | Yes. | Operators, Primary Administrator. | M10 |
| `GET /rest/v1/v_shadow_parity_summary` | PostgREST Read API | Per (session, orgunit) parity rollup. | Required | `security_invoker`; RLS on `shadow_runs`. | Yes. | Dashboards. | M10 |
| `GET /rest/v1/v_cutover_records` | PostgREST Read API | Flat immutable cutover records. | Required | `security_invoker`; RLS on `cutover_records`. | Yes. | Dashboards, auditors. | M10 |
| `ops.record_shadow_run(...)` | Internal-only Service | Compute matches/divergences, upsert shadow_runs. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | shadow-run-record only. | M10 |
| `ops.classify_divergence(...)` | Internal-only Service | Set taxonomy category. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | shadow-divergence-classify only. | M10 |
| `ops.upsert_readiness_check(...)` | Internal-only Service | Upsert checklist state. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | readiness-update only. | M10 |
| `ops.evaluate_cutover_gates(...)` | Internal-only Service | Compute all six gate results from live state. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | shadow-summary, record_cutover. | M10 |
| `ops.record_cutover(...)` | Internal-only Service | Evaluate gates, refuse on failure, write immutable record. | N/A | SECURITY DEFINER; EXECUTE `service_role` only. | Yes. | cutover-execute only. | M10 |

