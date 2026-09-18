---
Status: Approved (2026-07-20)
Version: 1.0
Phase: 5 — Backend / API Implementation
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Depends on: DATABASE_IMPLEMENTATION_COMPLETION_REPORT.md (Phase 4 closed), ADR-005 → ADR-015 (frozen)
Approval note: Approved with three documentation additions (see §21). No architectural changes.
---

# Phase 5 — Backend / API Implementation Plan

## 0. Purpose

Phase 4 delivered a production-grade multi-tenant PostgreSQL foundation. Phase 5 builds the application layer that exposes that foundation as a secure, testable, versioned API used by admins, teachers, and students. This plan defines *what* will be built, *in what order*, and *under what engineering discipline* — no code is written until this plan is reviewed and approved.

The plan is deliberately conservative: it favours "boring infrastructure" (ADR-010), the deterministic core (ADR-007), and the ingestion contract (ADR-013). No architectural decisions are re-opened here; where a design question is genuinely new it is called out as a **Deferred Decision** to be settled by a Phase-5 ADR before the affected milestone begins.

---

## 1. Backend Architecture Overview

**Runtime.** Supabase-hosted PostgreSQL (Phase 4 schema) + Supabase Edge Functions (Deno) as the only server-side compute. No long-running Node server, no custom Kubernetes — consistent with ADR-010.

**Layering.**

```text
┌────────────────────────────────────────────────────────────┐
│  Clients (React admin app, student view, future mobile)    │
├────────────────────────────────────────────────────────────┤
│  API surface                                               │
│   • PostgREST auto-API over SECURITY DEFINER read views    │
│   • Edge Functions for commands, workflows, integrations   │
├────────────────────────────────────────────────────────────┤
│  Service layer (inside Edge Functions)                     │
│   • Tenant/session context middleware                      │
│   • Domain services (ingestion, arrangement, session)      │
│   • Integration adapters (AI provider, storage, notify)    │
├────────────────────────────────────────────────────────────┤
│  Data layer                                                │
│   • RLS-enforced tables (canonical, ingestion, audit)      │
│   • SECURITY DEFINER resolvers & RPCs (Phase 4)            │
└────────────────────────────────────────────────────────────┘
```

**Principles.**

- The **database is the source of truth for authorization** (RLS + resolvers). The service layer *propagates* context; it never *decides* isolation.
- **Context propagation is identity-based, not connection-based.** JWT + `platform.resolve_request_context` + RLS is the mandatory path. Connection-local state (`SET` / `SET LOCAL` / GUCs) is unsafe across pooled Edge Function connections and is only permitted inside a single SECURITY DEFINER RPC transaction. See the normative note in `docs/v2/api/CONTEXT_PROPAGATION_MODEL.md`.
- The **deterministic core lives in the database and in pure TypeScript modules**. AI code sits at the edge and only writes to `ingestion.*`.
- **Every write path is auditable** via `audit.events`; no service may bypass this.
- **No privileged bypass** for internal services (ADR-012). Service role usage is limited to scheduled jobs and explicitly-audited maintenance RPCs.

## 2. API Boundary Definitions

Two surfaces, chosen for the smallest possible attack surface:

1. **Read surface (PostgREST).** Auto-generated REST over a curated set of **SECURITY DEFINER read views** in a new `api_read` schema. Views are the only PostgREST-exposed objects; base tables in `audit`, `metrics`, `ingestion` remain unreachable to clients.
2. **Command surface (Edge Functions).** All state-changing operations go through named endpoints under `/functions/v1/*`. Each endpoint is a thin controller that: authenticates → resolves tenant/session context → invokes a service → returns a typed result.

**Endpoint families (initial set).**

| Family | Purpose |
|---|---|
| `session.*` | health check, begin rollover, finalize, rollback |
| `ingestion.*` | upload timetable, list candidates, resolve findings, confirm candidate |
| `arrangement.*` | draft, regenerate, publish, unpublish, export |
| `admin.*` | approve access requests, manage roles, break-glass |
| `notify.*` | send arrangement notifications (invoked by publish) |
| `system.*` | version, health, feature flags |

Each family gets an OpenAPI-style contract file in `docs/v2/api/` before its milestone begins.

## 3. Service Layer Responsibilities

Services are **pure TypeScript modules** imported by Edge Functions. They do not import the Supabase client at module scope; the client is injected per request so context and audit tags travel with every query.

| Service | Owns |
|---|---|
| `ContextService` | Resolves `tenant_id`, `session_id`, `orgunit_scope`, `roles` from JWT; sets `SET LOCAL` GUCs for RLS resolvers. |
| `IdentityService` | Access requests, role grants, break-glass issuance/revocation. |
| `SessionService` | Session health, rollover state machine (delegates to Phase-4 RPCs). |
| `IngestionService` | File intake, provider-agnostic AI dispatch, candidate lifecycle, validation gate. |
| `ArrangementService` | Deterministic generator, draft/publish state machine, weekly cap ledger writes. |
| `AuditService` | Wraps `audit.next_sequence()` + `audit.events` inserts; single choke-point for event writes. |
| `NotificationService` | Fan-out to teachers/students via the chosen channel adapter. |
| `StorageService` | Signed-URL issuance and MIME/size policy for uploads and generated artefacts. |

Services communicate only via typed function calls; no shared mutable state.

## 4. Authentication & Authorization Flow

1. Client authenticates via Supabase Auth (existing) → JWT contains `sub` (auth user id).
2. Every Edge Function begins with `ContextService.resolve(req)`:
   - Load `identity.identities` row → canonical `person_id`.
   - Load effective `person_roles` for "now".
   - Compute effective `tenant_id`, allowed `orgunit_paths`, active `session_id`.
   - Reject the request early on missing/expired/ambiguous context.
3. Context is applied to the request-scoped PG connection via `SET LOCAL app.tenant_id`, `app.person_id`, `app.session_id`, `app.orgunit_scope` — the exact GUCs the Phase-4 resolvers read.
4. RLS + resolvers enforce isolation at the row level. Application-layer checks add **defense in depth** (ADR-012 A1) but are never the sole gate.
5. Break-glass access is a dedicated endpoint that writes `audit.breakglass_events` **before** elevating privileges and is scoped in time.

Client-side: `useAuth` continues to expose role flags; new `useTenantContext` hook surfaces `session_id`, `orgunit_scope`, and `capabilities` for UI gating (never for security decisions).

## 5. AI Ingestion Pipeline Architecture

Strict adherence to ADR-007 and ADR-013.

```text
Upload (xlsx/csv/pdf)
   │
   ▼
StorageService.persist ──► ingestion.candidates (state=received, version=v1)
   │
   ▼
IngestionService.parse (provider-independent adapter)
   │  ├── LovableAIAdapter (default)
   │  └── FutureProviderAdapter
   ▼
ingestion.candidates (state=parsed, payload=IngestionCandidate v1)
   │
   ▼
Deterministic validation gate  ──► ingestion.validation_findings
   │
   ▼
Human review UI (admin) — confidence is *informational only*
   │
   ▼
IngestionService.confirm  ──► writes to academic.* (canonical)
                             ──► audit.events
                             ──► candidate state=applied (frozen)
```

**Non-negotiables:** no auto-apply on high confidence; no runtime model retraining; no cross-tenant candidate visibility; provider identity never leaks past the adapter boundary.

## 6. Arrangement Engine Architecture

The engine is the **deterministic core** (ADR-007). It is a pure TypeScript module (`src/lib/generator.ts` remains the reference implementation and will be lifted into `services/arrangement/engine/`) with:

- Deterministic inputs: canonical timetable snapshot + absentee list + weekly ledger + policy rules (Sat CCA pool, senior gate, Vijay/Anjali XI C, Harpreet XII A, bare CLA — see memory).
- Deterministic output: a fully-formed draft arrangement + an explanation trace.
- Zero AI calls, zero network calls, zero clock reads (clock is injected).
- Property-based tests drive every scheduling invariant.

Publish is a separate transaction: `ArrangementService.publish` moves draft → published, increments `ops.weekly_sub_ledger`, writes audit, and enqueues notifications.

## 7. Scheduling Architecture

Two clocks:

- **User-triggered schedule** ("publish at 07:30"): stored as `scheduled_publish_at` on the draft; a cron job (Supabase scheduled function, 1-minute cadence) promotes due drafts via `publish_due_arrangements` RPC (already stubbed on the client).
- **System schedule**: nightly session health scan; weekly ledger rollover reminder; monthly audit partition creation (already handled by Phase-4 trigger, but the cron confirms).

All scheduled jobs run under a dedicated `scheduler` role with narrowly-scoped RPC grants — no blanket service_role.

## 8. Background Jobs / Workers

Implemented as **Supabase scheduled Edge Functions** (no external worker infra, per ADR-010):

| Job | Cadence | Purpose |
|---|---|---|
| `publish-due-arrangements` | 1 min | promote scheduled drafts |
| `session-health-scan` | nightly | populate `metrics.session_health` |
| `audit-partition-ensure` | daily | confirm next month's partition exists |
| `ingestion-stale-sweep` | hourly | expire abandoned candidates |
| `notification-retry` | 5 min | retry transient notification failures |

Each job is idempotent and emits `audit.events` for observability.

## 9. Notification Architecture

Provider-agnostic `NotificationService` with adapters:

- Email (default): via Lovable Cloud transactional email.
- In-app: writes to a `notifications` inbox table (Phase-5 addition, RLS-gated).
- Future: WhatsApp/SMS adapter — deferred, not in Phase-5 scope.

Publishing an arrangement enqueues one notification job per recipient; the notification service dedupes on `(arrangement_id, recipient_id, channel)`.

## 10. File Storage Strategy

- Buckets: `uploads/` (raw ingestion files, private), `exports/` (generated PDFs, short-lived signed URLs), `profile-media/` (existing).
- All uploads go through an Edge Function that validates MIME, size (≤10 MB), and virus-scans (future — placeholder adapter).
- Storage paths embed `tenant_id/session_id/…` and are enforced by storage RLS policies mirroring the DB policies.
- No public buckets except explicitly-marketing assets already in `public/`.

## 11. PDF / Image Generation Pipeline

- Rendering runs inside an Edge Function using a headless renderer (Deno + `@react-pdf/renderer` or server-side HTML→PDF via a lightweight adapter; final choice is a **Deferred Decision** — Phase-5 ADR before Milestone 9).
- Inputs: canonical arrangement snapshot (never live-joined) so exports are reproducible.
- Outputs: written to `exports/` bucket; a row in `ops.arrangement_exports` records provenance (who, when, checksum) for audit.
- Existing `arrangoExport.ts` is the reference for layout; it will be ported, not rewritten.

## 12. API Versioning Strategy

- URL-based: `/functions/v1/*` today; breaking changes bump to `/v2/*` and both run in parallel for one release cycle.
- Read views live in `api_read.v1_*`; a `v2_*` view can coexist during migration.
- `IngestionCandidate` follows the ADR-013 version-compatibility rule (major bump = new schema, minor = additive).
- Every endpoint returns `X-API-Version` and `X-Schema-Version` headers.

## 13. Error Handling Strategy

- Single error shape across all endpoints:
  ```json
  { "error": { "code": "ARRANGEMENT_CAP_EXCEEDED", "message": "...", "details": {...}, "correlation_id": "..." } }
  ```
- Error codes are enumerated in `docs/v2/api/errors.md` and are stable across versions.
- 4xx = client-correctable, 5xx = server fault; RLS denials surface as 403 with a generic message (never leak schema).
- Every 5xx writes an `audit.events` row with the correlation id; client displays the correlation id for support.
- Client-side: toast + inline error; never swallow.

## 14. Testing Strategy

Four tiers, all required for a milestone to be marked done (per project memory):

1. **Unit** — pure TS modules (engine, validators, adapters). Vitest, ≥90% branch coverage on engine.
2. **Contract** — every Edge Function has a request/response contract test using recorded fixtures.
3. **RLS integration** — runs the deployment verification checklist (Phase-4 deliverable) under a genuine non-privileged role in CI, not just locally.
4. **End-to-end** — Playwright flows: upload → parse → review → confirm → generate → publish → student view.

CI gates: all four tiers green + linter + typecheck before merge. No milestone closes without evidence attached to its delivery report.

## 15. Deployment Strategy

- **Environments:** `dev` (main branch preview), `staging` (pilot schools), `prod` (national).
- **Migrations:** every schema change is a numbered migration recorded in `platform.schema_migration_log`; migrations are applied via Supabase migration flow, never manually.
- **Edge Functions:** versioned deploys; previous version kept warm for 24h for instant rollback.
- **Shadow mode (ADR-015):** Phase 5 makes shadow mode operational — v2 runs in parallel with v1 for 2 weeks per school, telemetry compared, Cutover Verification Record produced before flip.
- **Rollback:** every milestone ships with a documented rollback (usually: revert edge function version + optional forward-fix migration; DB rollbacks are avoided by design).

---

## 16. Proposed Phase-5 Milestones

Sequenced so each milestone is independently shippable and unblocks the next. Each milestone follows the same discipline as Phase 4: design note → implementation → self-review → delivery report → user approval.

| # | Milestone | Deliverable |
|---|---|---|
| M1 | **Context & Auth Middleware** | `ContextService`, GUC propagation, defense-in-depth guard, contract tests |
| M2 | **Read Surface (api_read views)** | SECURITY DEFINER views for dashboards, audit, metrics; PostgREST exposure |
| M3 | **Session Lifecycle API** | Endpoints wrapping Phase-4 rollover RPCs + admin UI wiring |
| M4 | **Ingestion API (upload → parse → candidate)** | Storage intake, provider adapter, candidate persistence |
| M5 | **Ingestion Review & Confirmation** | Findings UI backend, deterministic validation gate, confirm-to-canonical |
| M6 | **Arrangement Engine Service** | Port `generator.ts` into service, deterministic tests, draft persistence |
| M7 | **Arrangement Publish & Ledger** | Publish state machine, weekly cap enforcement, audit + notifications enqueue |
| M8 | **Scheduling & Background Jobs** | All five scheduled jobs, idempotency proofs, dashboards |
| M9 | **Notifications & Export Pipeline** | Email adapter, in-app inbox, PDF generation, `arrangement_exports` |
| M10 | **Shadow Mode & Cutover Tooling** | Parity harness, Cutover Verification Record, operational checklist |
| M11 | **Hardening & Pilot Readiness** | Load tests, chaos drills, break-glass runbook, final production readiness report |

## 17. Deferred Decisions (require Phase-5 ADRs)

These are new decisions not settled by ADR-005..015; each will get an ADR before its milestone starts:

- **ADR-016 (pre-M2):** Read-view naming, ownership, and PostgREST exposure policy.
- **ADR-017 (pre-M4):** AI provider adapter contract & fallback policy.
- **ADR-018 (pre-M9):** PDF rendering runtime (react-pdf vs. HTML→PDF vs. external service).
- **ADR-019 (pre-M10):** Shadow-mode parity metric thresholds (numeric criteria beyond what ADR-015 specifies at the schema level).

## 18. Success Criteria for Phase 5

Phase 5 is complete when:

1. All 11 milestones are shipped and approved.
2. A pilot school can execute the full journey end-to-end without engineering intervention.
3. Shadow-mode parity meets ADR-015 criteria in staging.
4. Deployment verification checklist passes under a real non-privileged role in CI.
5. Break-glass, rollback, and DR drills have each been executed at least once.
6. A **Phase-5 Completion Report** is produced, mirroring the Phase-4 report.

## 19. Out of Scope for Phase 5

- Mobile apps (native).
- WhatsApp/SMS notifications.
- Multi-region deployment.
- Public parent portal.
- Any change to the frozen architecture or Phase-4 schema (would require a new ADR + phase reopening).

## 20. References

- `docs/v2/DATABASE_IMPLEMENTATION_COMPLETION_REPORT.md`
- `docs/v2/DATABASE_DESIGN_PHYSICAL.md`
- `docs/v2/RLS_DEPLOYMENT_VERIFICATION_CHECKLIST.md`
- `docs/adr/ADR-005` through `docs/adr/ADR-015`
- `docs/ARRANGEMENT_ENGINE.md`, `docs/AUTHENTICATION.md`, `docs/AUTHORIZATION_AND_PERMISSIONS.md`

---

## 21. Required Documentation Additions (per approval, 2026-07-20)

Three canonical documents must be produced as part of M1's documentation deliverable (or earlier). They are documentation-only — no architectural change:

1. **API Ownership Matrix** — `docs/v2/api/API_OWNERSHIP_MATRIX.md`. Every externally callable endpoint classified as *PostgREST Read API*, *Edge Function Command API*, *PostgREST RPC*, or *Internal-only Service*. For each: purpose, authentication required, authorization model, RLS dependency, expected caller. This becomes the canonical API contract.
2. **Canonical Request Lifecycle** — `docs/v2/api/REQUEST_LIFECYCLE.md`. Sequence diagram + narrative for: Browser → Lovable Cloud Auth → Edge Function → `ContextService` → Authorization (RLS + defense-in-depth) → Database → Audit → Response. Reference architecture for all future backend work.
3. **Observability Model** — `docs/v2/OBSERVABILITY.md`. Structured logging schema, correlation/request IDs, audit correlation, metrics collection, health endpoints, operational dashboards.

Each document is a hard prerequisite for closing M1's delivery report.

---

**Status:** Approved. Milestone 1 (Context & Auth Middleware) will open with a design note for review before any implementation.
