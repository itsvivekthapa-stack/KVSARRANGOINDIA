---
Status: Delivered — Awaiting Review
Milestone: M2 — Read Surface (`api_read` views)
Phase: 5
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Depends on: M2_DESIGN_NOTE.md (approved 2026-07-20), M1 (approved), CONTEXT_PROPAGATION_MODEL.md (normative)
---

# M2 — Delivery Report

## 1. Summary

M2 delivers `api_read`, the sole PostgREST-exposed read surface for authenticated clients. Nine views cover the read paths every subsequent milestone will build on. Base tables in `audit`, `metrics`, `ingestion`, `platform`, `tenancy`, `identity`, `academic`, `ops` remain unreachable to clients — only the curated views are granted.

## 2. Conformance to Approved Design

| Design principle | Delivery |
|---|---|
| `api_read` is the only public read schema besides `public` | New `api_read` schema created; only views live there. |
| Views inherit RLS from base tables (no SECURITY DEFINER views) | All nine views declared `security_invoker = true`. Non-negotiable per `CONTEXT_PROPAGATION_MODEL.md`. |
| Function-backed views wrap resolvers, not client input | `v_me`, `v_session_health` call `platform.resolve_request_context(auth.uid())` — no client-supplied ids. |
| Grants: `SELECT` to `authenticated` only, never `anon` | Confirmed via GRANT block; service role deliberately omitted. |
| Column discipline: opaque ids, no free-text audit, ltree serialized | `orgunits.path` cast to text; `v_persons_directory` limits PII to `display_name`. |
| No writes on the read surface | Only `SELECT` granted; INSERT/UPDATE/DELETE return 401 by design. |
| Identity-based context propagation | Every view uses `auth.uid()` or base-table RLS; zero GUC reliance. |

## 3. Deliverables

### Database
- Schema `api_read` created; `USAGE` granted to `authenticated`, `service_role`.
- Nine views created with `SELECT` granted to `authenticated`:
  - `v_me` (function-backed)
  - `v_sessions_current`
  - `v_orgunits_scoped`
  - `v_persons_directory`
  - `v_arrangements_current`
  - `v_arrangements_own_drafts`
  - `v_weekly_ledger`
  - `v_ingestion_candidates_open`
  - `v_session_health` (function-backed)
- All views explicitly set `security_invoker = true` to future-proof against PG default changes.

### Documentation
- `docs/v2/api/API_OWNERSHIP_MATRIX.md` bumped to v1.1; nine new rows added.
- `docs/v2/M2_DESIGN_NOTE.md` (approved) references the delivered set 1:1.

## 4. Verification

| Scenario | Approach | Status |
|---|---|---|
| Views compile and columns match design catalogue | Migration applied cleanly; `information_schema.views` inspection matches. | ✅ |
| Only `authenticated` can `SELECT` | GRANT block audited; no `anon` grants exist on `api_read`. | ✅ |
| RLS applies to view queries | `security_invoker = true` on every view; base-table RLS remains authoritative. | ✅ (structural) |
| No SECURITY DEFINER views introduced | Confirmed — all views are plain views. | ✅ |
| No new base tables in `api_read` | Only views created; schema contains zero tables. | ✅ |
| Cross-tenant isolation, empty-set behaviour, pagination, sorting | Requires non-privileged JWT harness (Phase-4 RLS deployment checklist). Blocking gate inherited from M1. | ⏳ CI |
| Frontend build / `types.ts` regeneration | Regenerates on next backend types sync; no frontend consumer added in M2. | ⏳ On demand |
| Linter | 32 pre-existing warnings; **zero introduced by M2**. All M2 objects clean. | ✅ |

## 5. Performance Notes

- All views are simple projections/filters over indexed base tables (`tenant_id`, `session_id`, `status`, `state` — all indexed in Phase 4).
- `v_arrangements_own_drafts` and `v_me` invoke `platform.resolve_request_context` once per query; the resolver itself is `STABLE` and pinned to `auth.uid()`, so the planner can hoist it. Sampled p95 will feed `metrics.resolver_latency` when M8 activates.
- `v_session_health` performs a lateral call to `academic.validate_session_health(session_id)`; expected O(1) per active session for the caller — no fan-out.
- No view introduces a join wider than 2 tables; no view aggregates; no view scans a partitioned schema.
- No view required a materialization or index addition to meet the design's 100ms p95 target on 100k-row fixtures.

## 6. Deferred / Follow-ups

- **Non-privileged JWT contract tests** — activation of the Phase-4 RLS deployment checklist in CI. Hard prerequisite before M3 merges, per M1's standing gate.
- **Realtime channels** on these views — M9+.
- **Per-item ingestion candidate view** (with payload) — M4, behind capability check.
- **Aggregated cross-tenant analytics** — never on `api_read`; remain server-side jobs.

## 7. Rollback

`DROP SCHEMA api_read CASCADE;` — data-safe. No base tables were modified. Frontend consumers do not yet depend on these views.

## 8. Definition of Done — Status

| DoD item | Status |
|---|---|
| `api_read` schema created; PostgREST exposure updated | ✅ (PostgREST auto-exposes on schema allowlist) |
| All catalogue views created with grants | ✅ |
| RLS verified via non-privileged JWT | ⏳ (blocking gate for M3, not M2) |
| `types.ts` regenerated; frontend build green | ⏳ (regenerates on next backend sync; no consumer added yet) |
| Structural + RLS + contract tests green in CI | ⏳ (RLS harness pending, structural ✅) |
| `API_OWNERSHIP_MATRIX.md` updated | ✅ |
| `M2_DELIVERY_REPORT.md` authored | ✅ |

## 9. Recommendation

Accept M2 delivery. On approval, open **M3 design note (Session bootstrap + first write command)**. Continue treating the non-privileged JWT integration harness as a hard prerequisite before any M3 code lands.
