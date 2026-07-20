---
Status: Approved
Milestone: M9 — Notifications & Export Pipeline
Date: 2026-07-20
Depends on: ADR-018 (rendering), ADR-007 (determinism), ADR-012 (isolation), M7 (publish)
---

# M9 Design Note — Notifications & Export Pipeline

## 1. Scope

Deliver the first user-visible artefact of Phase 5: a published arrangement can be **exported to PDF** and admins/teachers receive an **in-app notification** with a signed URL. Email and other channels are stubbed at the adapter boundary and deferred to a later milestone.

## 2. Non-goals

- Email/SMS/WhatsApp delivery (adapter interface only; no live provider in M9).
- Tenant-facing branding editor.
- Client-side PDF rendering.
- Push notifications.

## 3. Data model additions (Phase-4 physical, ADR-018 shape)

### 3.1 `ops.arrangement_exports`
Append-only export ledger. Immutable after insert.

Columns (essential):
- `id uuid pk`
- `tenant_id uuid` (RLS)
- `run_id uuid` — references `ops.arrangement_runs.id`
- `arrangement_id uuid` — references `ops.arrangements.id`
- `layout_version text` — semantic template version (e.g. `"kvs.v1"`)
- `renderer_version text` — implementation revision (e.g. `"pdf-lib@1.17-r1"`)
- `input_hash text` — snapshot hash captured at publish
- `branding_snapshot_hash text`
- `branding_snapshot jsonb` — full immutable capture
- `output_hash text` — sha-256 of PDF bytes
- `storage_path text`
- `content_type text` default `application/pdf`
- `content_encoding text` nullable
- `byte_size int`
- `dedupe_status text` — `fresh` | `deduped`
- `generated_by_person_id uuid`
- `correlation_id uuid`
- `created_at timestamptz default now()`

Uniqueness: `(run_id, layout_version, renderer_version, input_hash)` — dedupe key.

### 3.2 `ops.notifications`
Per-recipient in-app inbox. RLS: recipient reads own; admins read tenant-wide.

Columns:
- `id uuid pk`
- `tenant_id uuid`
- `recipient_person_id uuid`
- `kind text` — `arrangement.published`, `arrangement.exported`, …
- `subject text`
- `body_md text`
- `payload jsonb` (e.g. `{ run_id, export_id }`)
- `channel text` default `in_app`
- `state text` default `unread` — `unread|read|dismissed`
- `dedupe_key text` — unique per `(recipient_person_id, dedupe_key)`
- `created_at`, `read_at nullable`

### 3.3 Storage
Private bucket `exports`. Paths tenant-prefixed. Signed URL TTL default 15 min.

### 3.4 Config
`platform.app_config` entry `export.retention_days` default `90`.

## 4. Rendering pipeline

```
publish (M7)
  → export-service.requestExport(run_id)
      → load canonical run snapshot (view: api_read.v_arrangement_run_snapshot)
      → capture branding_snapshot from platform.tenant_branding
      → dedupe check on (run_id, layout_version, renderer_version, input_hash)
      → PdfRenderer.render(snapshot, branding) → bytes
      → upload to exports/<tenant>/<run>/<key>.pdf (upsert=false)
      → insert ops.arrangement_exports row
      → audit.record_event('export.generate', ...)
      → enqueue in-app notifications for authorised recipients
      → return { export_id, signed_url }
```

Determinism: `pdf-lib` PDF metadata (`CreationDate`, `ModDate`) is pinned to a stable timestamp derived from `input_hash` so byte output is stable across runs.

## 5. API surface

| Endpoint | Method | Capability | Purpose |
|---|---|---|---|
| `arrangement-export` | POST | `arrangement.export` | Generate (or dedupe) PDF for a published run, return signed URL |
| `arrangement-export-get` | POST | `arrangement.read` | Re-issue signed URL for existing export row |
| `notifications-list` | GET  | `notification.read.self` | Caller's inbox |
| `notifications-mark` | POST | `notification.read.self` | Mark read/dismissed |

Read view: `api_read.v_notifications_self` (RLS to caller).

## 6. Error additions

- `EXPORT_RUN_NOT_PUBLISHED (409)` — run must be in `published` state.
- `EXPORT_RENDER_FAILURE (500)`
- `EXPORT_STORAGE_FAILURE (502)`
- `EXPORT_NOT_FOUND (404)`
- `NOTIFICATION_NOT_FOUND (404)`

## 7. Failure semantics

- Upload after successful render but before ledger insert → orphan file. Reconciled by nightly job `ops.job_reconcile_export_orphans` (created in M9, scheduled via existing pg_cron pattern from M8; **deferred to M11 if operator UI needed** — but the SQL function ships now).
- Dedupe: if row already exists, return existing `storage_path` + fresh signed URL, `dedupe_status='deduped'`.

## 8. Security

- Bucket private; no anonymous reads.
- Signed URL scoped to specific object, TTL ≤ 15 min.
- Recipients enumerated server-side from role assignments — never client-provided.
- Notification `dedupe_key` prevents fan-out amplification on republish.

## 9. Deferred

- Email delivery adapter implementation (interface + noop adapter only in M9).
- Real-time notification push (Supabase realtime channel wiring).
- Tenant-configurable retention UI.
