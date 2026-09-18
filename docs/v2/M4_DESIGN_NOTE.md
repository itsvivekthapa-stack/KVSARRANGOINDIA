# M4 Design Note — Ingestion API (upload → parse → candidate)

**Status:** Proposed
**Date:** 2026-07-20
**Author:** Lead Software Engineer
**Governing ADRs:** ADR-007, ADR-012, ADR-013, ADR-017
**Depends on:** M1 (Context), M2 (Read Surface), M3 (Session Lifecycle), Phase-4 `ingestion.*` schema

---

## 1. Purpose

Milestone 4 opens the first *write* surface where external artifacts enter the system. It must:

1. Accept an uploaded artifact (timetable, roster, leave notice, CCA roster) from an authorized user.
2. Route the artifact through the frozen `IngestionProvider` adapter (ADR-017).
3. Persist the normalized result as an `ingestion.candidate` row — **temporary, provenance-tagged, unvalidated** (ADR-013).
4. Return a candidate handle the caller can poll or that M5 (Review & Confirmation) will consume.

M4 stops *before* deterministic validation and human confirmation. Those belong to M5. M4's job is to move an artifact from "outside the system" to "a candidate row that a human can review."

---

## 2. Non-Goals

- No deterministic validation gate (M5).
- No promotion of candidates to canonical facts (M5).
- No cross-provider failover (ADR-017 §3.2).
- No streaming provider responses.
- No PDF/image rendering beyond what the adapter needs.
- No changes to Phase-4 `ingestion.*` schema. Frozen.

---

## 3. Surface

Four Edge Functions, all thin controllers over service + RPC + adapter.

| Endpoint | Verb | Capability key | Purpose |
|---|---|---|---|
| `ingestion-upload-init` | POST | `ingestion.artifact.upload` | Mint a signed upload target + `ingestionRequestId` |
| `ingestion-submit` | POST | `ingestion.artifact.submit` | Dispatch artifact to adapter; persist candidate(s) |
| `ingestion-candidate-get` | GET | `ingestion.candidate.read` | Fetch candidate + warnings by id (tenant-scoped) |
| `ingestion-cancel` | POST | `ingestion.artifact.submit` | Cancel a pending/failed ingestion request |

All four go through the M1 `withContext` pipeline. All authorization is capability-based via `platform.role_capabilities`; no Edge Function duplicates authorization logic.

Read access to lists of candidates is delivered through an `api_read.v_ingestion_candidates` view (extends M2 read surface), not through these commands.

---

## 4. Request Lifecycle

```
Client                Edge Function                 Service Layer                DB / Adapter
  |                        |                             |                            |
  |  POST upload-init  --> |                             |                            |
  |                        | withContext (M1) ---------->|                            |
  |                        |                             | mint ingestionRequestId    |
  |                        |                             | signed upload URL          |
  |  <-- {url, id} --------|                             |                            |
  |                        |                             |                            |
  |  PUT artifact -------->|  (direct to storage)        |                            |
  |                        |                             |                            |
  |  POST submit --------->|                             |                            |
  |                        | withContext --------------->|                            |
  |                        |                             | idempotency check          |
  |                        |                             | provider = platform config |
  |                        |                             | dispatch adapter --------->| provider call
  |                        |                             |                            | raw response -> storage
  |                        |                             | <-- ParseResult -----------|
  |                        |                             | insert candidate(s) ------>| ingestion.candidates
  |                        |                             | audit.record_event ------->| audit.events
  |  <-- {candidateIds} ---|                             |                            |
```

Every step records `correlationId` + `ingestionRequestId`. No step bypasses `withContext`.

---

## 5. Idempotency (ADR-017 §3.4)

- `ingestion-upload-init` returns a fresh `ingestionRequestId` (UUIDv7). The client stores it and passes it back on `submit`.
- `ingestion-submit` is idempotent on `(tenantId, ingestionRequestId)`:
  - First call: dispatches adapter, inserts candidates, returns ids.
  - Repeat call (any outcome): returns the original ids and outcome without re-dispatching.
  - In-flight duplicate: returns `202` with the existing request state; no double-dispatch.
- Enforcement lives in the service layer, backed by a unique constraint on `(tenant_id, ingestion_request_id)` in `ingestion.candidates` (already present per Phase-4 schema; verify during implementation).

---

## 6. Adapter Integration (ADR-017)

- `IngestionProvider` interface lives in `supabase/functions/_shared/ingestion/provider.ts`.
- Default adapter: `lovable-ai-gateway` → `google/gemini-3-flash-preview` (per current gateway defaults).
- Adapter selection is per-tenant, read from platform configuration at cold-start.
- **Startup validation:** the Ingestion service constructs and validates all configured adapters before serving the first request; missing config → cold-start failure, not runtime failure.
- Adapters are **stateless**: no DB, no auth, no audit, no tenant lookups. Enforced by code review and by the fact that adapters are pure functions of `(config, ParseRequest)`.
- Raw responses are written to storage under `ingestion/raw/{tenantId}/{ingestionRequestId}.json`; only the `rawResponseRef` is stored in the candidate row.

---

## 7. Persistence

Candidates are inserted through a SECURITY DEFINER RPC `ingestion.record_candidate(...)` (to be added as part of M4 DB delta, if not already present) which:

1. Validates tenant + orgunit scope against the resolved context.
2. Inserts the candidate row with full `ProviderIdentity` split fields, `confidenceOverall`, `rawResponseRef`, and `warnings`.
3. Emits `audit.record_event` in the same transaction with `capability = 'ingestion.artifact.submit'`.
4. Returns the candidate id.

No Edge Function writes `ingestion.candidates` directly. This preserves the ADR-012 rule: SECURITY DEFINER RPCs are the only execution boundary for privileged writes.

If the M4 DB audit finds the required RPC missing, it is added as a minimal, additive migration — no schema changes to existing tables.

---

## 8. Authorization

New capability keys to seed in `platform.role_capabilities`:

- `ingestion.artifact.upload` — mint upload target
- `ingestion.artifact.submit` — dispatch adapter, create candidates
- `ingestion.candidate.read` — read own-tenant candidates

Role mappings (initial):

- **Primary Administrator:** all three
- **School Coordinator:** all three, scoped by orgunit ancestry (enforced by RLS on `ingestion.candidates`, not by the Edge Function)
- **Teacher:** none in M4

Cross-tenant access is impossible by construction: `withContext` binds `tenantId`; RLS on `ingestion.candidates` enforces it; adapters never see other tenants' data.

---

## 9. Error Contracts

Additions to `errors.md`:

| Code | HTTP | When |
|---|---|---|
| `INGESTION_REQUEST_INVALID` | 400 | Missing/malformed fields |
| `INGESTION_ARTIFACT_MISSING` | 400 | Storage ref not found on submit |
| `INGESTION_DUPLICATE_IN_FLIGHT` | 202 | Same `ingestionRequestId` already processing |
| `INGESTION_PROVIDER_TIMEOUT` | 504 | Adapter timeout budget exceeded |
| `INGESTION_PROVIDER_UNAVAILABLE` | 502 | Provider 5xx after retry |
| `INGESTION_PROVIDER_RATE_LIMITED` | 429 | Provider 429 |
| `INGESTION_PROVIDER_MALFORMED` | 502 | Adapter could not normalize response |
| `INGESTION_EMPTY` | 200 | Success, zero candidates (informational body flag) |
| `AUTH_MISSING` / `AUTH_INVALID` / `AUTHZ_DENIED` | — | Inherited from M1 |

All errors deterministic and documented; no free-form messages leak provider internals.

---

## 10. Audit (ADR-012 §3, ADR-017 §3.3)

Every submit — success or failure — writes exactly one audit event with:

- `correlation_id`, `ingestion_request_id`
- `actor` (person id from context)
- `tenant_id`, `orgunit_scope`
- `capability = 'ingestion.artifact.submit'`
- `provider`, `gateway`, `model_id`, `adapter_version` (split per Amendment 1)
- `latency_ms`
- `outcome` (`success` | `empty` | `timeout` | `unavailable` | `rate_limited` | `malformed` | `duplicate`)
- `candidate_ids[]` on success
- `raw_response_ref` on any provider execution

Audit failures MUST fail the whole request (no silent success).

---

## 11. Observability

New dashboards under `OBSERVABILITY.md`:

- Submit rate, success rate, empty rate per tenant
- p50/p95/p99 latency per `provider` / `gateway` / `modelId`
- Timeout, unavailable, rate-limit counts per provider
- Duplicate-request rate (signal for client bugs)
- Candidate creation vs. eventual confirmation ratio (feeds M5 metrics)

All metrics keyed on the split identity fields so provider migration is a filter change.

---

## 12. Testing

Required test coverage before M4 delivery:

1. **Authorized happy path** — upload → submit → candidate row + audit event.
2. **Idempotency** — repeat submit returns original ids, no second adapter dispatch, no second audit event.
3. **Concurrent duplicate submits** — one wins, other returns `202` with existing state.
4. **Unauthorized** — missing capability → `AUTHZ_DENIED`, no adapter call, no audit write.
5. **Cross-tenant** — attempt to read another tenant's candidate → RLS denies; no data leak in error body.
6. **Adapter timeout** — fixture forces slow response → `INGESTION_PROVIDER_TIMEOUT`, audit records outcome + latency.
7. **Adapter malformed output** — fixture returns junk → `INGESTION_PROVIDER_MALFORMED`, raw response retained.
8. **Rate limited** — fixture returns 429 → `INGESTION_PROVIDER_RATE_LIMITED`, no retry.
9. **Empty candidates** — fixture returns valid empty result → `INGESTION_EMPTY`, candidate row not created, audit records `empty`.
10. **Startup validation** — invalid provider config → cold-start failure, no request served.
11. **Fail-closed auth** — no JWT → `AUTH_MISSING`, no adapter call.
12. **Adapter isolation** — static check: adapter files import no DB client, no audit module, no context module.

All adapter tests use recorded fixtures. No live provider calls in CI.

---

## 13. Files to Add / Change

New:

- `supabase/functions/_shared/ingestion/provider.ts` — `IngestionProvider` interface + types
- `supabase/functions/_shared/ingestion/lovable-gateway-adapter.ts` — default adapter
- `supabase/functions/_shared/ingestion/service.ts` — persistence + idempotency + audit orchestration
- `supabase/functions/_shared/ingestion/config.ts` — startup validation
- `supabase/functions/ingestion-upload-init/index.ts`
- `supabase/functions/ingestion-submit/index.ts`
- `supabase/functions/ingestion-candidate-get/index.ts`
- `supabase/functions/ingestion-cancel/index.ts`
- `docs/v2/api/ingestion.md` — contract, failure matrix, idempotency semantics
- `docs/v2/M4_DELIVERY_REPORT.md` (post-implementation)

Changed:

- `docs/v2/api/API_OWNERSHIP_MATRIX.md` — add four endpoints
- `docs/v2/api/errors.md` — add ingestion error codes
- `docs/v2/OBSERVABILITY.md` — add provider/gateway/model dashboards
- `platform.role_capabilities` — seed three new capability keys
- If missing: `ingestion.record_candidate` SECURITY DEFINER RPC (additive)
- If missing: `api_read.v_ingestion_candidates` view (additive)

No changes to any Phase-4 table structure.

---

## 14. Open Questions (to resolve during implementation, not blockers)

1. Storage bucket layout for raw responses (single bucket vs per-tenant) — implementation detail, will follow ADR-012 tenant-scoped naming.
2. Whether `ingestion-cancel` needs its own capability key or shares `ingestion.artifact.submit` — leaning shared.
3. Exact retention window for `raw_response_ref` after candidate lifecycle ends — likely aligned with candidate TTL (ADR-013).

---

## 15. Definition of Done

- Four Edge Functions deployed, thin controllers only.
- Adapter interface frozen and used exclusively.
- Startup validation active.
- Idempotency verified with concurrent-request test.
- All 12 test scenarios green.
- Documentation (`API_OWNERSHIP_MATRIX`, `errors`, `OBSERVABILITY`, `api/ingestion.md`) synchronized.
- Zero architecture drift; zero direct writes to `ingestion.*` from Edge Functions.
- M4 Delivery Report submitted for review.

---

Awaiting decision. On approval, M4 implementation begins with the DB delta audit (RPC + read view + capability seeds) followed by adapter + service + endpoints.
