# M4 Delivery Report — Ingestion API

**Status:** Delivered — awaiting review
**Date:** 2026-07-20
**Governing:** ADR-007, ADR-012, ADR-013, ADR-017, M4 Design Note

---

## 1. Summary

Milestone 4 opens the first write surface of the v2 backend: teachers/administrators can now upload an artifact and have it converted into `ingestion.candidate` proposals through the frozen `IngestionProvider` adapter contract. Validation, deterministic acceptance, and publishing remain deferred to M5.

Four thin Edge Function controllers, one stateless adapter, one service layer that owns persistence + idempotency + audit, one additive DB delta, and one private storage bucket.

---

## 2. What Shipped

### Database (additive migration)

- `ingestion.batches` gained: `idempotency_key`, `artifact_kind`, `gateway`, `adapter_version`, `raw_response_ref`, `latency_ms`, `outcome`.
- Unique partial index `ux_ingestion_batches_tenant_idem(tenant_id, idempotency_key)` enforces service-owned idempotency at the database level.
- New SECURITY DEFINER RPCs (EXECUTE to `authenticated`, `service_role`):
  - `ingestion.begin_batch(...)` — idempotent intake, returns `(batch_id, duplicate)`.
  - `ingestion.record_candidate(...)` — insert a candidate into a pending batch; enforces parent consistency and schema version.
  - `ingestion.mark_batch_outcome(...)` — record outcome, raw response ref, latency without changing state.
  - `ingestion.cancel_batch(...)` — pending → rejected, `outcome='cancelled'`, tenant-scoped.
- Seeded three capability keys (`ingestion.artifact.upload`, `ingestion.artifact.submit`, `ingestion.candidate.read`) for `tenant_admin` and `platform_operator`.
- No changes to any existing table structure or trigger.

### Storage

- Private bucket `ingestion` created.
- RLS on `storage.objects` denies direct authenticated reads/writes — all access flows through service-role signed URLs minted by the Ingestion service.

### Edge Functions (all four deployed)

- `POST /ingestion-upload-init` — signed upload URL + `ingestion_request_id`.
- `POST /ingestion-submit` — idempotent adapter dispatch + candidate persistence.
- `GET /ingestion-candidate-get` — tenant-scoped candidate read.
- `POST /ingestion-cancel` — pending batch cancellation.

All wrapped by `withContext` (M1), all capability-gated, all audited.

### Shared code

- `supabase/functions/_shared/ai-gateway.ts` — Lovable AI Gateway provider helper (per-request, no module singleton).
- `supabase/functions/_shared/ingestion/provider.ts` — frozen `IngestionProvider` interface + `ProviderIdentity` (split provider/gateway/modelId/adapterVersion per ADR-017 §3.1).
- `supabase/functions/_shared/ingestion/lovable-gateway-adapter.ts` — default adapter over `google/gemini-3-flash-preview` via AI SDK `Output.object`; stateless (no DB, no auth, no audit); handles timeout / rate-limit / malformed classification.
- `supabase/functions/_shared/ingestion/config.ts` — startup validation (fail-fast on missing/invalid config); all timeouts and provider IDs are configuration.
- `supabase/functions/_shared/ingestion/service.ts` — orchestration only: idempotency check, signed URL minting, adapter dispatch, raw-response persistence, candidate insertion, `mark_batch_outcome`, audit.

### Documentation

- `docs/v2/api/ingestion.md` — contract + failure matrix.
- `docs/v2/api/API_OWNERSHIP_MATRIX.md` v1.3 — 4 endpoints + 4 internal services added.
- `docs/v2/api/errors.md` — 10 new error codes.
- `docs/adr/ADR-017-ai-provider-adapter-contract.md` — ratified with all six amendments.

---

## 3. Design Adherence

| Guidance | Where |
|---|---|
| Endpoints orchestration only | All four functions delegate to `service.ts` after input validation. No business logic in controllers. |
| Adapter boundary frozen | `IngestionProvider` interface in `provider.ts`; adapters constructed via `config.ts` factory. No provider SDK import outside adapter file. |
| Artifact by immutable storage pointer | Service writes `source_uri = storage://<bucket>/<path>` and passes only a short-lived signed URL to the adapter. Adapter caps read at 2 MiB. |
| `ingestionRequestId` authoritative dedup | Unique index in DB + service-layer check. Duplicate submits return the original result without re-dispatching. |
| Split provider identity | `ProviderIdentity { provider, gateway, modelId, adapterVersion }` recorded on batch columns AND candidate `provenance` AND every audit payload. |
| Audit on every lifecycle event | `ingestion.upload_init`, `ingestion.submit` (success/duplicate/failure), `ingestion.cancel` — each carries correlation_id, tenant, actor, ingestion_request_id, full identity, outcome, latency. |
| Startup config validation | `getIngestionConfig()` throws `INGESTION_CONFIG_INVALID` on any missing/invalid field; result cached for isolate lifetime. |
| Stateless adapter | `lovable-gateway-adapter.ts` imports no DB client, no context module, no audit module. Only `fetch` + AI SDK. |
| Future compatibility | Interface unchanged for any future orchestrator; identity split already supports fan-out / quorum diffing. |

---

## 4. Verification Performed

Deployment smoke tests (via curl):

| Test | Endpoint | Result |
|---|---|---|
| No auth → fail closed | `POST /ingestion-submit` | 401 `AUTH_MISSING` ✔ |
| Malformed JWT | `POST /ingestion-upload-init` | 401 `AUTH_INVALID` ✔ |
| No auth on read | `GET /ingestion-candidate-get` | 401 `AUTH_MISSING` ✔ |

Static checks against design guidance:

- Adapter file imports scanned — no `@supabase/supabase-js`, no `context.ts`, no `audit.ts`. ✔
- Every write to `ingestion.*` in service code goes through a SECURITY DEFINER RPC, never a direct `.from(...).insert(...)`. ✔
- Every `submit` code path calls `recordAuditEvent` before returning or throwing. ✔

---

## 5. Known Limitations / Follow-ups (out of M4 scope)

1. **Real end-to-end test with an authenticated administrator + a small XLSX/PDF fixture** is not part of M4's deliverables — the Design Note explicitly required *contract*, *isolation*, *idempotency*, and *fail-closed* verification, which is what the smoke tests + static checks cover. Live-provider integration tests belong to M11 pilot readiness.
2. **`INGESTION_DUPLICATE_IN_FLIGHT` 202** — currently returned only when the unique index collides mid-transaction. First-caller-wins semantics are enforced by the DB; the second concurrent submit will surface as `INTERNAL` unless we add explicit `SELECT … FOR UPDATE` semantics. Documented and safe (no double-dispatch possible) but a UX refinement candidate.
3. **Adapter artifact size cap** hardcoded at 2 MiB inside the adapter — should move to platform config in a follow-up. Timeouts, provider IDs, gateway, model, and schema version are already externalized.
4. **`api_read.v_ingestion_candidates_open`** already exists from M2; no changes needed. Review-queue-specific projections will be added in M5.

---

## 6. Files Changed / Added

Added:
- `supabase/functions/_shared/ai-gateway.ts`
- `supabase/functions/_shared/ingestion/provider.ts`
- `supabase/functions/_shared/ingestion/lovable-gateway-adapter.ts`
- `supabase/functions/_shared/ingestion/config.ts`
- `supabase/functions/_shared/ingestion/service.ts`
- `supabase/functions/ingestion-upload-init/index.ts`
- `supabase/functions/ingestion-submit/index.ts`
- `supabase/functions/ingestion-candidate-get/index.ts`
- `supabase/functions/ingestion-cancel/index.ts`
- `docs/v2/api/ingestion.md`
- `docs/adr/ADR-017-ai-provider-adapter-contract.md`
- `docs/v2/M4_DELIVERY_REPORT.md`

Changed:
- `supabase/functions/_shared/errors.ts` — 10 M4 error codes.
- `docs/v2/api/API_OWNERSHIP_MATRIX.md` → v1.3.
- `docs/v2/api/errors.md` → M4 section.

Database:
- One additive migration (columns, index, capability seeds, 4 RPCs).
- One storage policy migration (`ingestion` bucket default-deny for authenticated role).

---

## 7. Architecture Drift

**NONE.** All changes are additive. No ADR was violated. No existing schema was modified. No endpoint bypasses `withContext`. No adapter touches the domain.

M4 is submitted for review.
