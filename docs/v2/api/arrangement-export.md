---
Status: Stable
API: v1
Milestone: M9
---

# Arrangement Export & Notifications API

All endpoints follow the canonical request lifecycle (`docs/v2/api/REQUEST_LIFECYCLE.md`). Errors use the shared code catalogue (`docs/v2/api/errors.md`).

## `POST /functions/v1/arrangement-export`

Generate (or dedupe) a PDF export for a **published** arrangement run and return a short-lived signed URL.

**Capability:** `arrangement.export`

Request:
```json
{ "run_id": "<uuid>" }
```

Response `200`:
```json
{
  "export_id": "<uuid>",
  "storage_path": "<tenant>/<run>/<layout>-<renderer>-<hash>.pdf",
  "signed_url": "https://.../object/sign/exports/...",
  "dedupe_status": "fresh" | "deduped",
  "layout_version": "kvs.v1",
  "renderer_version": "pdf-lib@1.17.1-r1",
  "input_hash": "<hex>",
  "byte_size": 12345,
  "content_type": "application/pdf"
}
```

Errors: `EXPORT_RUN_NOT_PUBLISHED`, `ARRANGEMENT_RUN_NOT_FOUND`, `EXPORT_RENDER_FAILURE`, `EXPORT_STORAGE_FAILURE`, `CAPABILITY_DENIED`.

**Determinism (ADR-018):** the same `(run_id, layout_version, renderer_version, input_hash)` always resolves to the same ledger row and byte-identical PDF. Regeneration is a no-op.

## `POST /functions/v1/arrangement-export-get`

Re-issue a signed URL for an existing export.

**Capability:** `arrangement.export`

Request: `{ "export_id": "<uuid>" }`
Response: same shape as above (`dedupe_status` reflects the original insert).
Errors: `EXPORT_NOT_FOUND`.

## `GET /functions/v1/notifications-list?state=unread&limit=50`

List the caller's in-app inbox (server-scoped to `recipient_person_id = current person`).

**Capability:** `notification.read.self`

Response `200`:
```json
{ "items": [ { "id": "...", "kind": "arrangement.exported", "subject": "...", "state": "unread", "created_at": "..." } ] }
```

## `POST /functions/v1/notifications-mark`

Change the state of a notification the caller owns.

Request: `{ "id": "<uuid>", "state": "read" | "dismissed" | "unread" }`
Response: `{ "id": "...", "state": "read", "read_at": "..." }`
Errors: `NOTIFICATION_NOT_FOUND`, `INVALID_INPUT`.

## Storage bucket

- Bucket `exports` is **private**. All access is via signed URLs (default TTL 15 minutes, configurable via `platform.app_config['export.signed_url_ttl_seconds']`).
- Path layout: `<tenant_id>/<run_id>/<layout>-<renderer>-<input_hash>.pdf`.
- Retention default 90 days via `platform.app_config['export.retention_days']` (sweep job deferred to M11 operator tooling per M9 delivery report).
