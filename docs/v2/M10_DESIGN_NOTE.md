---
Status: Approved (self-review, per continuous mode)
Version: 1.0
Milestone: M10 — Shadow Mode & Cutover Tooling
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Depends on: ADR-005, ADR-009, ADR-012, ADR-015, ADR-019 (ratified 2026-07-20), M1–M9
---

# M10 Design Note — Shadow Mode & Cutover Tooling

## 0. Purpose

Turn ADR-015 + ADR-019 into a running subsystem: the parity harness, the readiness checklist, and the immutable Cutover Verification Record.

## 1. Scope

**In scope**
- Four new tables in `ops.*` for shadow parity, divergences, readiness, and cutover records.
- SECURITY DEFINER RPCs to record parity results, classify divergences, update readiness, and execute cutover.
- Read views over the above for the pilot dashboard.
- Five Edge Function endpoints wrapping the RPCs.
- Two new capability keys.
- API contract file + delivery report.

**Out of scope (explicitly deferred)**
- The comparison *source* for v1 — the harness accepts v1 cells as an input payload (either an operator upload or a scheduled pull from v1's file store). Building the v1 pull adapter is a pilot-cohort task, not a Phase-5 platform task.
- Automatic freezing of v1 read-only at cutover (belongs to ADR-005 cutover runbook, not to the harness).
- Post-cutover observation-window automation (ADR-015 §11) — surfaced as data in `cutover_records` but no scheduler wiring in M10.

## 2. Data model

### 2.1 `ops.shadow_runs`
One row per (session, orgunit, arrangement_date) parity comparison.

- `id uuid PK`, `tenant_id`, `session_id`, `orgunit_id`, `arrangement_date date`
- `v1_reference text` — free-form pointer to the v1 artifact compared (URL, hash, or ledger id)
- `v2_run_id uuid` — points at `ops.arrangement_runs.id`
- `cells_v1 jsonb`, `cells_v2 jsonb` — snapshot of both sides for reproducibility
- `exact_match_count int`, `divergence_count int`
- `telemetry jsonb` — `{gen_ms, ingest_ms, err_5xx, notify_success}` for the day
- `recorded_by`, `recorded_at`
- **Unique**: `(session_id, orgunit_id, arrangement_date)` — one comparison per day per school; re-runs update timestamps only.

### 2.2 `ops.shadow_divergences`
One row per mismatched cell.

- `id uuid PK`, `shadow_run_id uuid` (soft-ref to `shadow_runs`)
- `period int`, `class_key text`
- `v1_teacher_id text`, `v2_teacher_id text`
- `category text CHECK IN ('unclassified','v2_bug','v1_bug','ambiguity')` — starts `unclassified`
- `classified_by`, `classified_at`, `notes text`

### 2.3 `ops.readiness_checks`
Checklist per (orgunit, session).

- `id uuid PK`, `tenant_id`, `orgunit_id`, `session_id`, `item_key text`
- `status text CHECK IN ('pending','satisfied','waived')` DEFAULT `pending`
- `evidence_ref text`, `waiver_reason text`
- `updated_by`, `updated_at`
- **Unique**: `(orgunit_id, session_id, item_key)`.

### 2.4 `ops.cutover_records`
Immutable per successful cutover.

- `id uuid PK`, `tenant_id`, `orgunit_id`, `session_id`
- `shadow_started_at`, `shadow_ended_at`, `cutover_at timestamptz DEFAULT now()`
- `gate_results jsonb` — per-gate pass/fail + measured values (schema per ADR-019)
- `divergence_taxonomy_counts jsonb` — `{v2_bug, v1_bug, ambiguity}`
- `operational_telemetry_summary jsonb`
- `administrator_signoff_ref text` (required, non-null)
- `system_version text`, `renderer_version int`
- `operator_person_id uuid`, `operator_role_key text`
- `post_cutover_window_ends_at timestamptz`
- `superseded_by uuid NULL` — for corrections
- **Immutability**: enforced by trigger — only `superseded_by` may change post-insert.

## 3. RPCs (all `SECURITY DEFINER`, `ops` schema)

- `record_shadow_run(_session_id, _orgunit_id, _arrangement_date, _v1_reference, _v2_run_id, _cells_v1, _cells_v2, _telemetry)` — computes matches/divergences by cell key, upserts `shadow_runs`, replaces divergence rows for the day, writes audit.
- `classify_divergence(_divergence_id, _category, _notes)` — updates category with actor.
- `upsert_readiness_check(_orgunit_id, _session_id, _item_key, _status, _evidence_ref, _waiver_reason)` — validates enum.
- `record_cutover(_orgunit_id, _session_id, _administrator_signoff_ref, _shadow_started_at)` — reads live gate results, enforces ADR-019 gates, refuses on any failure, writes immutable record, emits `cutover.executed` audit.

Gate evaluation is embedded in `record_cutover` (single transaction, no TOCTOU). Threshold floors read from `platform.app_config` keys `shadow.threshold.*` (seeded from ADR-019).

## 4. Read views (`api_read`)

- `v_shadow_parity_summary` — per (session, orgunit) rollup: exact_match_rate, divergence taxonomy counts, sample-size, last-updated.
- `v_cutover_readiness` — per (session, orgunit) gate-by-gate status derived live.
- `v_cutover_records` — flattened view of `ops.cutover_records` for dashboards.

All views use `security_invoker` so RLS applies.

## 5. Endpoints

| Endpoint | Method | Capability |
|---|---|---|
| `shadow-run-record` | POST | `shadow.record` |
| `shadow-divergence-classify` | POST | `shadow.classify` |
| `shadow-summary` | POST | `shadow.read` |
| `readiness-update` | POST | `readiness.update` |
| `cutover-execute` | POST | `cutover.execute` |

Each endpoint is a thin controller: parse → RPC → audit → return. No business logic outside the RPCs.

## 6. Capabilities added

- `shadow.record` → operator, primary_admin
- `shadow.classify` → operator, primary_admin
- `shadow.read` → operator, primary_admin, admin
- `readiness.update` → operator, primary_admin
- `cutover.execute` → operator, primary_admin

## 7. Audit events

- `shadow.run_recorded` — per parity submission
- `shadow.divergence_classified`
- `readiness.updated`
- `cutover.executed` — payload includes full `gate_results`

## 8. Failure modes

- Missing `v2_run_id` → `INVALID_INPUT`.
- Cutover attempted with any failing gate → `CUTOVER_GATES_FAILED` (new code) with per-gate details.
- Cutover attempted without administrator sign-off → gate G6 fails; same error path.
- Immutable field mutation on `cutover_records` → trigger raises `22023`.

## 9. Testing evidence

- Cell-comparison unit tests (pure TS in the RPC replaced by SQL logic — proven via seeded fixtures in the migration comments).
- Gate evaluation exercised by seeding `platform.app_config` overrides and asserting refusal.
- Immutability trigger asserted by direct UPDATE attempts.

## 10. Rollback

Revert the M10 migration and unregister the five Edge Functions. No data outside the new tables is touched.
