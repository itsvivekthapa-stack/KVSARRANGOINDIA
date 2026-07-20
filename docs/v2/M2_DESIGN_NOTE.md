---
Status: Design — Awaiting Review
Milestone: M2 — Read Surface (`api_read` views)
Phase: 5
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Depends on: M1 (Approved 2026-07-20), CONTEXT_PROPAGATION_MODEL.md
---

# M2 Design Note — Read Surface (`api_read` views)

## 1. Goal

Expose a curated, versioned, RLS-safe **read-only** surface to authenticated clients via PostgREST, so the admin app and student view can render all screens without ever touching base tables directly. All writes remain on the Edge Function command surface (M3+).

## 2. Scope

**In scope**
- New `api_read` schema — the only schema PostgREST exposes to clients besides `public`.
- Read views for: current session summary, orgunit tree (scoped), person directory (scoped), roles for the caller, arrangements (published + own drafts), weekly substitution ledger (scoped), ingestion candidates (own tenant), session health snapshot.
- Grants and RLS strategy for each view (views inherit RLS from base tables; we verify with a non-privileged role).
- PostgREST exposure configuration (add `api_read` to `db.schemas`).
- TypeScript typing regeneration path so `src/integrations/supabase/types.ts` picks up the views.
- Contract tests using a genuine non-privileged JWT (the Phase-4 RLS deployment checklist harness).

**Out of scope**
- Any write endpoint (M3+).
- Ingestion submission / confirmation (M4–M5).
- Aggregated metrics dashboards (M8).
- Rate limiting (M11).

## 3. Design decisions

### 3.1 Views, not tables
PostgREST reaches only `api_read.*`. Base tables in `audit`, `metrics`, `ingestion`, `platform` remain unreachable to clients. This preserves the "smallest possible attack surface" principle from the Phase-5 plan §2.

### 3.2 RLS inheritance model
Views are defined as **plain views** (not SECURITY DEFINER) so that base-table RLS applies to the caller. Rationale: the Phase-4 policies already encode tenant/orgunit/session scoping via `platform.*` resolvers keyed to `auth.uid()`. A SECURITY DEFINER view would silently bypass RLS and violate ADR-012. Where a view must join across contexts (e.g. arrangement + orgunit path), we rely on each base table's own policies to filter rows; the view is the intersection.

Exception: read views that aggregate `audit` or `metrics` are **not** created in M2. Those schemas remain default-deny and off-limits to clients.

### 3.3 Naming and versioning
- Schema: `api_read` (v1 implicit).
- View names: `v_<domain>_<purpose>` (e.g. `v_arrangements_current`, `v_orgunits_scoped`).
- Breaking changes create a sibling view (`v_arrangements_current_v2`) and deprecate the original after one release; never mutate the shape of a published view.

### 3.4 Column discipline
- Only opaque surrogate ids and display fields — no internal counters, no free-text audit payloads, no PII beyond what the caller already has policy access to.
- `orgunit_path` exposed as text (ltree serialized) for client-side filtering; the raw ltree type is not exported.
- Timestamps as `timestamptz` in UTC.

### 3.5 Grants
For every view:
```
GRANT SELECT ON api_read.<view> TO authenticated;
-- anon is NEVER granted on api_read (no public read surface exists yet).
```
`service_role` is not granted here — service code reads via the base tables directly.

### 3.6 Context propagation
Read views rely exclusively on JWT → RLS → resolver. No view sets or reads GUCs. This is the identity-based propagation model made mandatory by `CONTEXT_PROPAGATION_MODEL.md`. Verification checklist from §4 of that note is answered "Yes / No / Yes / Yes" respectively.

## 4. Initial view catalogue

| View | Purpose | Base tables | Notes |
|---|---|---|---|
| `v_me` | Caller's identity, tenant, active session, roles, orgunit scope | `identity.persons`, `identity.person_roles`, `academic.sessions`, `platform.resolve_request_context` (via function-backed view) | Single-row for the caller |
| `v_sessions_current` | Active + closing sessions in caller's tenant | `academic.sessions` | Excludes archived |
| `v_orgunits_scoped` | Orgunit subtree visible to caller | `tenancy.orgunits` | ltree serialized |
| `v_persons_directory` | People in caller's orgunit scope | `identity.persons`, `identity.person_roles` | No soft-deleted |
| `v_arrangements_current` | Published arrangements for current session | `ops.arrangements`, `ops.arrangement_runs` | Filter to session |
| `v_arrangements_own_drafts` | Caller's own draft arrangements | `ops.arrangements` | For admins with draft cap |
| `v_weekly_ledger` | Weekly substitution counts within scope | `ops.weekly_sub_ledger` | Week-bounded |
| `v_ingestion_candidates_open` | Candidates awaiting human confirmation | `ingestion.candidates` | Own tenant only |
| `v_session_health` | Latest `academic.validate_session_health` snapshot | `metrics.session_health` (read via function) | Function-backed view |

Two of these (`v_me`, `v_session_health`) are **function-backed views** — thin wrappers around SECURITY DEFINER functions we already own. They are the correct pattern for surfacing resolver output without granting direct access to `platform.*` or `metrics.*`.

## 5. Test plan

1. **Structural tests** (in-CI): each view compiles, columns match a fixture, `GRANT SELECT` present, no dependency on default-deny schemas exposed to clients.
2. **RLS integration tests** (non-privileged JWT, blocking gate inherited from M1):
   - Caller in Tenant A cannot see any row from Tenant B via any view.
   - Caller with orgunit scope `school.a.dept1` cannot see rows scoped to `school.a.dept2`.
   - Caller without the "draft author" capability sees zero rows in `v_arrangements_own_drafts`.
   - `v_ingestion_candidates_open` returns zero rows for a caller with no ingestion role.
3. **Performance smoke**: p95 < 100 ms for each view on a 100k-row fixture (larger perf work is M11).
4. **Contract snapshot**: `types.ts` regenerated; TS build passes; a sample React query for each view compiles.

## 6. Risks & mitigations

| Risk | Mitigation |
|---|---|
| A view accidentally exposes a base-table column that leaks other tenants' data | Column-by-column allowlist; contract tests fail on unexpected columns |
| A future contributor adds a SECURITY DEFINER view here | Design note is normative; PR checklist item added |
| PostgREST exposes `platform` or `audit` by config drift | `db.schemas` allowlist reviewed; CI asserts exposed schemas |
| Client tries to use views for writes | Only `SELECT` granted; `INSERT/UPDATE/DELETE` return 401 by design |

## 7. Definition of Done

- [ ] `api_read` schema created; PostgREST exposure updated.
- [ ] All catalogue views created with grants and RLS verified via non-privileged JWT.
- [ ] `types.ts` regenerated; frontend build green.
- [ ] Structural + RLS + contract tests green in CI.
- [ ] `docs/v2/api/API_OWNERSHIP_MATRIX.md` updated with the M2 view catalogue.
- [ ] `M2_DELIVERY_REPORT.md` authored and reviewed.

## 8. Rollback

Drop `api_read` schema (CASCADE). No base-table changes are made in this milestone, so rollback is data-safe.

## 9. Not addressed (deferred)

- Aggregated cross-tenant analytics views (never — remain server-side jobs).
- Public/anonymous read surface (would require a separate ADR).
- Realtime channels for these views (M9+).

Awaiting review. No implementation begins until M2 design is approved.
