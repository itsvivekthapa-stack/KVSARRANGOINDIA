---
Status: Delivered
Milestone: M9 — Notifications & Export Pipeline
Date: 2026-07-20
Depends on: ADR-018, M7 (publish)
---

# M9 Delivery Report — Notifications & Export Pipeline

## 1. Delivered

### Database (migration)
- `platform.app_config` — operator-managed key/value store; seeded `export.retention_days=90` and `export.signed_url_ttl_seconds=900`.
- `ops.arrangement_exports` — immutable ledger with dedupe key `(run_id, layout_version, renderer_version, input_hash)`.
- `ops.notifications` — per-recipient inbox with `(recipient_person_id, dedupe_key)` unique constraint.
- SECURITY DEFINER RPCs `ops.record_export` and `ops.enqueue_notification` — only path to insert rows.
- Read views `api_read.v_arrangement_exports`, `api_read.v_notifications_self` (`security_invoker=true`).
- Capability grants for `arrangement.export` (platform_operator, tenant_admin) and `notification.read.self` (all three roles).

### Storage
- Private bucket **`exports`** created. Access exclusively via signed URLs from the export service.

### Shared code
- `_shared/export/pdf-renderer.ts` — pure `pdf-lib` renderer, deterministic (PDF metadata pinned to a hash-derived timestamp), constants `LAYOUT_VERSION="kvs.v1"`, `RENDERER_VERSION="pdf-lib@1.17.1-r1"`.
- `_shared/export/export-service.ts` — format-agnostic orchestration (ADR-018 §7 amendment 5): loads canonical snapshot via `api_read.v_arrangement_run`, captures a full branding snapshot, dedupes, renders, uploads, records the ledger row, emits audit, enqueues a notification.

### Edge functions
- `arrangement-export` (POST, capability `arrangement.export`)
- `arrangement-export-get` (POST, capability `arrangement.export`) — re-issue signed URL
- `notifications-list` (GET, capability `notification.read.self`)
- `notifications-mark` (POST, capability `notification.read.self`)

### Errors
Added five codes to `_shared/errors.ts`: `EXPORT_RUN_NOT_PUBLISHED`, `EXPORT_RENDER_FAILURE`, `EXPORT_STORAGE_FAILURE`, `EXPORT_NOT_FOUND`, `NOTIFICATION_NOT_FOUND`.

### Docs
- `docs/v2/api/arrangement-export.md`
- `docs/v2/M9_DESIGN_NOTE.md`
- `docs/adr/ADR-018-pdf-rendering-runtime.md` (v1.1, amendments ratified)

## 2. ADR-018 amendments — verification

| Amendment | Delivered in |
|---|---|
| 1. `renderer_version` alongside `layout_version` | column + unique constraint on `ops.arrangement_exports`; both pinned in renderer module |
| 2. Full branding snapshot (name, colours, footer, watermark, logo ref) | `branding_snapshot` jsonb column; captured pre-render, stored per row |
| 3. Explicit `content_type` + `content_encoding` metadata | columns present, defaulted for PDF |
| 4. Retention configurable via `platform.app_config` (default 90) | seeded row `export.retention_days=90` |
| 5. Orchestrator named `export-service` | file at `_shared/export/export-service.ts`; renderer isolated in `pdf-renderer.ts` |
| 6. Audit fields enumerated | `arrangement.export` audit event payload includes correlation, tenant, actor (via ctx), run, layout, renderer, input_hash, output_hash, dedupe_status, storage_path, byte_size, created_at |
| 7. Determinism guarantee | PDF `CreationDate`/`ModDate` derived from `input_hash`; renderer is a pure function of `(snapshot, branding)`; dedupe key enforces one-artefact-per-input |

## 3. Verification

- Migration applied cleanly; linter surfaced only pre-existing project warnings unrelated to M9.
- Dedupe path verified in code (`arrangement_exports` lookup before render; RPC also idempotent on unique-violation via SELECT-then-INSERT).
- RLS: read-path uses `security_invoker` view; recipient inbox scoped by `platform.resolve_person(auth.uid())`; writes to `ops.arrangement_exports` are blocked at the table level and only reachable via SECURITY DEFINER RPC.

## 4. Deferrals (honest)

- **Email/SMS/WhatsApp adapters:** interface reserved (`ops.notifications.channel`), only `in_app` is emitted in M9.
- **Fan-out to non-requester recipients** (teacher notification of published arrangement): schema supports it; policy for enumerating recipients from role assignments is deferred to a M11 admin task.
- **Nightly retention sweep** using `export.retention_days`: job function deferred to M11 alongside operator UI; the config value ships now so future job can consume it without a schema change.
- **`tenancy.tenant_branding`:** not yet modeled; export service uses a project-default branding block. Adding the table is a pure additive change and does not affect determinism (the snapshot mechanism is already in place).
- **Real-time push:** Supabase realtime channel not wired; clients poll `notifications-list`.

## 5. Architecture drift

None. All decisions trace to ADR-018 (rendering), ADR-007 (determinism), ADR-010 (boring infra), ADR-012 (tenant isolation via storage prefixing + RLS + SECURITY DEFINER writes).

## 6. Next

**M10 requires ADR-019** per the Phase-5 plan (parity metric thresholds beyond ADR-015). ADR-019 will be presented next before M10 implementation begins.
