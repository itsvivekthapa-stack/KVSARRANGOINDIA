---
Status: Baseline (M1)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# API Error Codes

Stable, enumerated error codes returned by every Phase-5 Edge Function. Codes are contract; they must not change meaning across versions. Adding a new code is a minor version bump.

## Shape

```json
{
  "error": {
    "code": "CONTEXT_NO_ACTIVE_SESSION",
    "message": "Tenant has no active academic session",
    "details": { "tenant_id": "…" },
    "correlation_id": "…"
  }
}
```

## Codes (M1 baseline)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `AUTH_MISSING` | 401 | No Bearer token. | Sign in. |
| `AUTH_EXPIRED` | 401 | Token expired. | Refresh session. |
| `AUTH_INVALID` | 401 | Token malformed or rejected by auth server. | Sign in again. |
| `CONTEXT_NO_IDENTITY` | 403 | Authenticated but no `identity.identities` row. | Request access. |
| `CONTEXT_DISABLED_USER` | 403 | Identity exists but is not active. | Contact administrator. |
| `CONTEXT_NO_ACTIVE_SESSION` | 409 | Tenant has no active academic session. | Wait for admin to activate a session. |
| `CONTEXT_AMBIGUOUS` | 409 | Multiple candidate identities for auth uid. | Contact administrator (data issue). |
| `CAPABILITY_DENIED` | 403 | Defense-in-depth capability check failed. | Not permitted. |
| `METHOD_NOT_ALLOWED` | 405 | HTTP method not accepted by endpoint. | Fix caller. |
| `INTERNAL` | 500 | Unhandled server error. | Provide correlation id to support. |

## Codes added in M3 (Session Lifecycle API)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `INVALID_INPUT` | 400 | Request body/params failed shape validation. | Fix caller. |
| `SESSION_NOT_FOUND` | 404 | Session id not visible under RLS or does not exist. | Verify caller's tenant/session context. |
| `SESSION_STATE_INVALID` | 409 | The session's current state does not permit this transition. | Refresh state; do not retry blindly. |
| `SESSION_HEALTH_FAILED` | 409 | `validate_session_health` reported failing checks. | Address failing checks and retry. |

## Codes added in M4 (Ingestion API)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `INGESTION_REQUEST_INVALID` | 400 | Body/params failed shape or tenant-scope validation. | Fix caller. |
| `INGESTION_ARTIFACT_MISSING` | 400 | The referenced artifact is not present in storage. | Re-upload the file. |
| `INGESTION_DUPLICATE_IN_FLIGHT` | 202 | The same `ingestion_request_id` is currently processing. | Poll for the original result. |
| `INGESTION_PROVIDER_TIMEOUT` | 504 | AI provider exceeded the configured timeout budget. | Retry later; do not resubmit immediately. |
| `INGESTION_PROVIDER_UNAVAILABLE` | 502 | Provider returned 5xx or network error after retry. | Retry with backoff. |
| `INGESTION_PROVIDER_RATE_LIMITED` | 429 | Provider rate limit. | Respect retry-after; do not auto-retry. |
| `INGESTION_PROVIDER_MALFORMED` | 502 | Provider returned unparseable output; raw response retained. | Contact support with `correlation_id`. |
| `INGESTION_CANDIDATE_NOT_FOUND` | 404 | Candidate not visible in caller tenant. | Verify id / tenant context. |
| `INGESTION_BATCH_NOT_CANCELLABLE` | 409 | Batch is not in `pending` state. | Refresh batch state. |
| `INGESTION_CONFIG_INVALID` | 500 | Ingestion provider configuration missing or invalid. | Ops: check `LOVABLE_API_KEY` / `INGESTION_*` env. |

## Codes added in M5 (Ingestion Review & Confirmation)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `INGESTION_BATCH_NOT_FOUND` | 404 | Batch not visible under caller tenant. | Verify id / tenant context. |
| `INGESTION_BATCH_NOT_VALIDATABLE` | 409 | Batch has no candidates in `new` state. | Nothing to do; refresh batch state. |
| `INGESTION_CANDIDATE_NOT_REVIEWABLE` | 409 | Candidate state ∉ {validated, invalid}. | Run validation first. |
| `INGESTION_CANDIDATE_HAS_ERRORS` | 409 | Attempted `accepted` on a candidate with `error` findings. | Fix upstream or `reject`. |
| `INGESTION_ALREADY_REVIEWED` | 409 | A review action already exists for this candidate. | Reviews are immutable; use a new candidate. |
| `INGESTION_ALREADY_PROMOTED` | 200 | Promotion is idempotent; returned canonical id from original call. | Treat as success. |
| `INGESTION_PROMOTION_UNSUPPORTED` | 400 | No promoter registered for this `candidate_type` (currently `timetable_slot`, `other`). | Do not retry; feature will land in a later milestone. |
| `INGESTION_SESSION_NOT_MUTABLE` | 409 | Parent session is `draft` or `archived`. | Cannot promote into a locked session. |
| `INGESTION_CORRECTION_REQUIRED` | 400 | `action='corrected'` submitted without `correction_payload`. | Include the corrected payload. |
| `INGESTION_CANDIDATE_NOT_ACCEPTED` | 409 | Promotion attempted before an `accepted`/`corrected` review. | Record review first. |

Later milestones append their own codes (e.g. `ARRANGEMENT_CAP_EXCEEDED`). Every addition must land here in the same PR.




## Codes added in M6 (Arrangement Engine)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `ARRANGEMENT_SESSION_NOT_MUTABLE` | 409 | Target session state ∉ {active, closing}. | Wait for session activation or use another session. |
| `ARRANGEMENT_INPUT_INVALID` | 400 | Missing core fields or absentees not an array. | Fix payload and retry. |
| `ARRANGEMENT_NO_CANDIDATE_TEACHERS` | 409 | Engine produced zero assignments; diagnostics attached. | Review absentees / suspensions. |
| `ARRANGEMENT_ENGINE_FAILURE` | 500 | Engine threw or persistence RPC failed. | Retry; if persists, cite `correlation_id`. |
| `ARRANGEMENT_RUN_NOT_FOUND` | 404 | Run not visible under caller RLS. | Verify `run_id` and tenant scope. |

## Codes added in M7 (Arrangement Publish & Ledger)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `ARRANGEMENT_RUN_NOT_PUBLISHABLE` | 409 | Run has no draft/scheduled rows. | Regenerate draft. |
| `ARRANGEMENT_STALE_INPUT` | 409 | Canonical inputs changed since generation. | Regenerate draft and retry. |
| `ARRANGEMENT_CAP_EXCEEDED` | 409 | Weekly substitution cap exceeded; `details.violations` lists teachers. | Rebalance absentees or raise cap. |
| `ARRANGEMENT_SCHEDULE_IN_PAST` | 400 | `publish_at` ≤ now(). | Pick a future time. |
| `ARRANGEMENT_NOT_SCHEDULABLE` | 409 | Arrangement already published or superseded. | Refresh state. |

## Codes added in M9 (Export & Notifications)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `EXPORT_RUN_NOT_PUBLISHED` | 409 | Export requested for an unpublished run. | Publish first. |
| `EXPORT_RENDER_FAILURE` | 500 | Deterministic renderer failed. | Retry; cite `correlation_id`. |
| `EXPORT_STORAGE_FAILURE` | 502 | Signed URL upload failed. | Retry. |
| `EXPORT_NOT_FOUND` | 404 | Export not visible under caller RLS. | Verify id/tenant. |
| `NOTIFICATION_NOT_FOUND` | 404 | Notification not visible or not owned. | Refresh inbox. |

## Codes added in M10 (Shadow Mode & Cutover)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `SHADOW_RUN_INVALID` | 400 | Parity input missing/malformed (dates, cells, refs). | Fix payload and retry. |
| `SHADOW_DIVERGENCE_NOT_FOUND` | 404 | Divergence not visible under caller RLS. | Refresh list. |
| `READINESS_ITEM_INVALID` | 400 | Missing key/status, or `waived` without reason. | Provide the missing field. |
| `CUTOVER_GATES_FAILED` | 409 | One or more ADR-019 gates failed; `details.gates` contains per-gate JSON. | Address the failing gate(s), do not retry blindly. |
| `CUTOVER_ALREADY_RECORDED` | 409 | Reserved for future dedupe path; not raised by M10 (record allows multiple, chained via `superseded_by`). | — |

