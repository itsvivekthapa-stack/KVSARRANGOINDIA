---
Status: M4
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# Ingestion API

M4 delivers the first *write* surface: artifact upload, adapter dispatch, and candidate persistence. Validation, deterministic acceptance, and publishing are deferred to M5+.

## Endpoints

All endpoints go through `withContext` (M1) and are audited (M3 audit backbone).

### `POST /functions/v1/ingestion-upload-init`

Capability: `ingestion.artifact.upload`.

Request:
```json
{ "artifact_kind": "timetable", "source_kind": "xlsx", "filename": "class-x-a.xlsx" }
```

Response 200:
```json
{
  "ingestion_request_id": "…uuid…",
  "upload": {
    "bucket": "ingestion",
    "path": "artifacts/<tenant>/<ingestion_request_id>/<filename>",
    "signed_url": "…",
    "token": "…",
    "method": "PUT"
  }
}
```

`ingestion_request_id` is the immutable idempotency key (ADR-017 §3.4). The client stores it and sends it back on `submit`. Signed upload URL TTL: `INGESTION_UPLOAD_TTL_SECONDS` (default 900s).

### `POST /functions/v1/ingestion-submit`

Capability: `ingestion.artifact.submit`.

Request:
```json
{
  "ingestion_request_id": "…uuid…",
  "orgunit_id": "…uuid…",
  "artifact_path": "artifacts/<tenant>/<ingestion_request_id>/<filename>",
  "artifact_kind": "timetable",
  "source_kind": "xlsx",
  "hints": { "grade": "X" }
}
```

Response 200 (success or empty):
```json
{
  "batch_id": "…", "ingestion_request_id": "…",
  "duplicate": false, "outcome": "success",
  "candidate_ids": ["…"],
  "provider": "google", "gateway": "lovable-ai-gateway",
  "model_id": "google/gemini-3-flash-preview", "adapter_version": "1.0.0",
  "latency_ms": 4210, "raw_response_ref": "storage://ingestion/raw/<tenant>/<id>.json"
}
```

**Idempotency.** Repeat submits with the same `ingestion_request_id` return the original result with `duplicate: true`. No second adapter dispatch, no duplicate candidates.

### `GET /functions/v1/ingestion-candidate-get?id=<uuid>`

Capability: `ingestion.candidate.read`. Returns a single candidate row (tenant-scoped by RLS + belt-and-braces service check).

### `POST /functions/v1/ingestion-cancel`

Capability: `ingestion.artifact.submit`. Body: `{ "batch_id": "…" }`. Transitions a `pending` batch to `rejected` with `outcome='cancelled'`. Errors with `INGESTION_BATCH_NOT_CANCELLABLE` if the batch is not `pending`.

## Failure Matrix

| Outcome | HTTP | Error code | Notes |
|---|---|---|---|
| success | 200 | — | Candidates created. |
| empty | 200 | — | Adapter returned zero candidates; no candidates created; batch marked `empty`. |
| duplicate | 200 | — | Same `ingestion_request_id` seen before. |
| in-flight duplicate | 202 | `INGESTION_DUPLICATE_IN_FLIGHT` | Concurrent submit collided on unique key. |
| provider timeout | 504 | `INGESTION_PROVIDER_TIMEOUT` | Budget exceeded (`INGESTION_TIMEOUT_MS`). |
| provider 5xx / network | 502 | `INGESTION_PROVIDER_UNAVAILABLE` | One retry inside adapter, then fail. |
| provider 429 | 429 | `INGESTION_PROVIDER_RATE_LIMITED` | No auto-retry. |
| provider malformed | 502 | `INGESTION_PROVIDER_MALFORMED` | Raw response retained. |
| missing artifact | 400 | `INGESTION_ARTIFACT_MISSING` | Path not present in storage. |
| bad request | 400 | `INGESTION_REQUEST_INVALID` / `INVALID_INPUT` | Shape/tenant scope violation. |
| unauthorized | 403 | `CAPABILITY_DENIED` | Missing capability. |
| auth missing | 401 | `AUTH_MISSING` | No Bearer token. |
| config bad | 500 | `INGESTION_CONFIG_INVALID` | Startup config invalid; fails fast. |

## Adapter Contract (ADR-017)

The `IngestionProvider` interface is frozen. All adapters share the same shape:

```
interface IngestionProvider {
  readonly identity: { provider, gateway, modelId, adapterVersion };
  parse(input: ParseRequest): Promise<ParseResult>;
}
```

Adapters are stateless: no DB, no auth, no audit, no tenant lookups. They receive a short-lived signed URL for the artifact and return normalized candidates plus a provenance envelope.

## Audit Record

Every submit — success or failure — writes one `ingestion.submit` audit event:

- `correlation_id`, `ingestion_request_id`
- `actor` (person id from context), `tenant`
- `provider`, `gateway`, `model_id`, `adapter_version`
- `outcome`, `latency_ms`, `candidate_ids[]`, `raw_response_ref`, `warnings[]`
