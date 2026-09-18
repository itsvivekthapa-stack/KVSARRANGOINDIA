---
Status: Accepted
Version: 1.1
Date: 2026-07-20
Author: Lead Software Engineer
Depends on: ADR-002, ADR-007, ADR-010, ADR-012
Enables: M9 — Notifications & Export Pipeline
---

# ADR-018 — PDF Rendering Runtime & Export Pipeline

## 1. Executive Summary

Server-side PDF exports of published arrangements are rendered **inside the Edge Function runtime** using [`pdf-lib`](https://pdf-lib.js.org/), a pure-JS PDF builder that runs unchanged on Deno. No headless browser, no rendering microservice, no external SaaS. Outputs are written to a private `exports/` storage bucket and delivered to admins/teachers as short-lived signed URLs.

The renderer is a **pure function** of a normalized arrangement snapshot plus an immutable branding snapshot. Same input → identical bytes.

## 2. Decision

- **Runtime:** Deno Edge Functions (existing, ADR-002/ADR-010).
- **Library:** `pdf-lib` (MIT), imported from `esm.sh`. No Chromium, no `@react-pdf/renderer` (React runtime unnecessary), no HTML→PDF converters.
- **Renderer identity:** every rendered artefact carries both `layout_version` (semantic template evolution) and `renderer_version` (implementation revision). Reproducibility uniqueness key: `(run_id, layout_version, renderer_version, input_hash)`.
- **Branding snapshot:** at export time a full immutable branding block is captured — logo storage ref, school name, organization name, colour palette, footer text, watermark configuration. The renderer never re-queries branding on regeneration.
- **Storage:** private bucket `exports`, path `<tenant_id>/<run_id>/<layout_version>-<renderer_version>-<input_hash>.pdf`. Metadata persisted alongside includes `content_type` and `content_encoding` (nullable) to keep future formats (PNG, ZIP, DOCX) uniform.
- **Retention:** default **90 days**, configurable via `platform.app_config` key `export.retention_days`. No tenant UI in M9 — operator-managed.
- **Naming:** the orchestration service is named **`export-service`** (format-agnostic). Only the pdf renderer module itself is PDF-specific.
- **Audit:** every export records `correlation_id`, `tenant_id`, `actor_person_id`, `run_id`, `layout_version`, `renderer_version`, `input_hash`, `output_hash`, `dedupe_status`, `storage_path`, `byte_size`, `timestamp`.
- **Determinism guarantee:** identical `(input_hash, branding_snapshot_hash, layout_version, renderer_version)` MUST yield byte-identical output. Any renderer change that breaks this MUST bump `renderer_version`.

## 3. Rationale

- **Boring infrastructure (ADR-010):** no new runtime, no new operational surface.
- **Deterministic core (ADR-007):** renderer is pure; branding is snapshotted; PDF metadata (CreationDate, ModDate, Producer) is pinned to deterministic values.
- **Tenant isolation (ADR-012):** every read/write goes through the standard RLS-scoped client; storage paths are tenant-prefixed and objects are private.
- **AI-free (ADR-013/ADR-017):** rendering is deterministic, no AI in the export path.

## 4. Alternatives Rejected

- **Chromium via `puppeteer`/`playwright`:** violates ADR-010 (heavyweight runtime), non-deterministic output, cold-start cost.
- **External SaaS (DocRaptor, PDFShift):** adds a trust boundary, tenant data leaves our perimeter, network dependency.
- **`@react-pdf/renderer`:** pulls in the React runtime for zero benefit; layout capability is a superset of what we need.

## 5. Trade-offs

- Layout expressivity is manual (positioned text/lines/shapes, no CSS engine). Acceptable — arrangement sheets are tabular and stable.
- Fonts must be embedded explicitly; standard 14 PDF fonts cover our present needs, DejaVu Sans is embedded for non-ASCII.

## 6. Out of Scope

- WYSIWYG template editor for tenants.
- Print-driver / IPP integration.
- Multi-artefact ZIP bundles (reserved via generic `content_type` field).

## 7. Amendments Ratified (v1.1)

1. Renderer versioning separate from layout versioning — persisted and part of the uniqueness key.
2. Full branding snapshot (not just asset refs) captured per export.
3. Explicit `content_type` + `content_encoding` storage metadata.
4. Retention default 90 days, operator-configurable via `platform.app_config`.
5. Shared orchestrator named `export-service`; pdf-specific code isolated behind `PdfRenderer`.
6. Audit fields enumerated (§2).
7. Determinism regression guarantee formalised.
