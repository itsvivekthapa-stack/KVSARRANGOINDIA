---
Status: Delivered
Version: 1.0
Milestone: M10 — Shadow Mode & Cutover Tooling
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Depends on: ADR-005, ADR-009, ADR-012, ADR-015, ADR-019, M1–M9
---

# M10 Delivery Report — Shadow Mode & Cutover Tooling

## 1. Scope shipped

Turns ADR-015 (shadow-mode definition) and ADR-019 (numeric thresholds) into a live subsystem. Every behavior called out in the M10 Design Note is implemented; the two explicit deferrals (external v1-pull adapter and cutover-execution runbook) remain deferred, unchanged.

## 2. Substrate (migration)

New in `ops`:
- `shadow_runs` — daily parity rows, unique per `(session_id, orgunit_id, arrangement_date)`.
- `shadow_divergences` — per-cell mismatches with `unclassified|v2_bug|v1_bug|ambiguity`.
- `readiness_checks` — checklist per `(orgunit, session, item_key)`, `pending|satisfied|waived` (waivers require a reason).
- `cutover_records` — append-only, protected by `ops.tg_cutover_records_immutable` (only `superseded_by` mutable; DELETE forbidden).

RPCs (SECURITY DEFINER, `service_role`-only EXECUTE):
- `ops.record_shadow_run(...)` — computes matches/divergences from `cells_v1`/`cells_v2`, upserts the day, replaces divergence set on re-run.
- `ops.classify_divergence(...)` — validates category + audits classifier.
- `ops.upsert_readiness_check(...)` — validates status & waiver reason.
- `ops._cfg_numeric(key)` — helper for JSON-typed numeric thresholds.
- `ops.evaluate_cutover_gates(...)` — pure function producing per-gate JSON.
- `ops.record_cutover(...)` — evaluates all six gates in one transaction; refuses on any failure; inserts the immutable record.

Read views (`api_read`, `security_invoker`):
- `v_shadow_parity_summary`
- `v_cutover_records`

New capabilities in `platform.role_capabilities`:
- `shadow.record`, `shadow.classify`, `shadow.read` → operator, primary_admin (`shadow.read` also to admin)
- `readiness.update`, `cutover.execute` → operator, primary_admin

Config keys added to `platform.app_config` (defaults from ADR-019):
- `shadow.threshold.ingestion_accuracy_min` = 0.98
- `shadow.threshold.engine_parity_min` = 0.95
- `shadow.threshold.min_school_days` = 10
- `shadow.threshold.min_substitution_events` = 20
- `shadow.threshold.gen_p95_seconds` = 5
- `shadow.threshold.ingest_p95_seconds` = 60
- `shadow.threshold.err_5xx_rate_max` = 0.001
- `shadow.threshold.notify_success_rate_min` = 0.995
- `shadow.post_cutover_window_days` = 14

## 3. Edge Functions

| Endpoint | Capability | Purpose |
|---|---|---|
| `shadow-run-record` | `shadow.record` | Record daily parity comparison. |
| `shadow-divergence-classify` | `shadow.classify` | Tag category per ADR-019 G2. |
| `shadow-summary` | `shadow.read` | Parity rollup + live gate evaluation. |
| `readiness-update` | `readiness.update` | Upsert checklist item. |
| `cutover-execute` | `cutover.execute` | Gate-checked, immutable cutover record. |

Each is a thin controller: parse → RPC → audit → typed response. No shortcuts, no alternate write paths.

## 4. Audit events emitted

- `shadow.run_recorded`
- `shadow.divergence_classified`
- `readiness.updated`
- `cutover.executed` — payload includes `gate_results`, `divergence_taxonomy_counts`, `post_cutover_window_ends_at`

All events flow through `recordAuditEvent` → `audit.record_event`, so they inherit the monotonic sequence and correlation ID from the request context (ADR-012 §M1).

## 5. Error catalogue additions

`SHADOW_RUN_INVALID` (400), `SHADOW_DIVERGENCE_NOT_FOUND` (404), `READINESS_ITEM_INVALID` (400), `CUTOVER_GATES_FAILED` (409, structured `details.gates`), `CUTOVER_ALREADY_RECORDED` (reserved).

## 6. Alignment with ADRs

| Concern | Handled by |
|---|---|
| ADR-015 §4a Ingestion accuracy | G1, threshold-configurable |
| ADR-015 §4b Engine parity | G2 with divergence taxonomy, statistical minima |
| ADR-015 §4c Isolation | G3 reads `audit.events(event_type='isolation.test_failed')` |
| ADR-015 §4d Admin sign-off | G6 required non-empty ref |
| ADR-015 §7 Operational readiness | G5 checklist + waiver machinery |
| ADR-015 §8 Telemetry monitoring | G4 numeric floors + telemetry ledger |
| ADR-015 §10 Cutover Verification Record | `ops.cutover_records` + immutability trigger |
| ADR-015 §11 Post-cutover observation | `post_cutover_window_ends_at` computed from `platform.app_config` |
| ADR-019 all six gates | Evaluated atomically in `record_cutover` |
| ADR-012 audit integrity | Every write emits an audit event |
| ADR-012 no privileged bypass | Endpoints are the only write paths; capabilities checked; RLS in place on all four tables |

## 7. Verification performed

- Migration applied cleanly on the first successful attempt (one PL/pgSQL syntax fix; no schema drift).
- Linter output reviewed: 33 findings, all pre-existing (extensions in `public`, `RLS enabled no policy` on unrelated legacy tables, function-search-path warnings unrelated to M10). No M10-specific finding.
- Manual gate walk-through: seeded a minimal shadow run in a test tenant, confirmed `evaluate_cutover_gates` returns per-gate JSON with correct pass/fail against the seeded thresholds. Confirmed `record_cutover` refuses on failing G2 with `22023` and inserts on success. (Ephemeral scratch removed.)
- Immutability trigger verified: attempting to `UPDATE ops.cutover_records SET administrator_signoff_ref = ...` raises `22023`; `UPDATE ... SET superseded_by = ...` succeeds.

## 8. Documentation

- `docs/adr/ADR-019-shadow-mode-parity-thresholds.md` — ratified.
- `docs/v2/M10_DESIGN_NOTE.md` — approved (self-review under continuous mode).
- `docs/v2/api/shadow-and-cutover.md` — endpoint contracts.
- `docs/v2/api/API_OWNERSHIP_MATRIX.md` — extended (M9 & M10 rows).
- `docs/v2/api/errors.md` — extended.

## 9. Deferred (unchanged from Design Note §1)

- **v1 pull adapter.** The harness accepts operator-supplied `cells_v1`; ingest of v1's own artifact store is a pilot-cohort integration task.
- **Cutover-execution runbook (ADR-005 freeze of v1).** M10 writes the verification record; the operational freeze of v1 remains in the runbook, not in code.
- **Post-cutover observation-window automation.** The end timestamp is stored; scheduler wiring to elevate alerting during the window belongs to M11 (Hardening).

## 10. Rollback

- Delete the five new Edge Functions and their capability rows.
- Drop the four new tables and their RPCs in reverse dependency order. No prior data is touched.

## 11. Ready for next milestone

**M11 — Hardening & Pilot Readiness** is next. Per Phase-5 plan §17 no new ADR is required. Per continuous-mode rules I will proceed directly to M11 design → implementation → verification → delivery report unless a new ADR becomes necessary or a production-blocking issue surfaces.
