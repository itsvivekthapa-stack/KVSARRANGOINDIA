# Shadow Mode & Cutover API

Milestone: **M10** — Shadow Mode & Cutover Tooling
Governing ADRs: ADR-005, ADR-009, ADR-012, ADR-015, ADR-019

All endpoints go through `withContext` and require a valid authenticated session bound to the same tenant as the referenced `session_id` and `orgunit_id`. All writes are audited (`shadow.*`, `readiness.*`, `cutover.*`). All state-changing logic lives in SECURITY DEFINER RPCs; endpoints are thin controllers.

---

## `POST /functions/v1/shadow-run-record`
**Capability:** `shadow.record`

Records the parity result for one school-day of shadow operation.

**Request**
```json
{
  "session_id": "uuid",
  "orgunit_id": "uuid",
  "arrangement_date": "2026-08-04",
  "v1_reference": "s3://v1-archive/2026-08-04.pdf | ledger:1234",
  "v2_run_id": "uuid",
  "cells_v1": [{ "period": 1, "class_key": "XI-A", "teacher_id": "T-001" }],
  "cells_v2": [{ "period": 1, "class_key": "XI-A", "teacher_id": "T-002" }],
  "telemetry": {
    "gen_ms": 1800, "ingest_ms": 42000,
    "err_5xx_rate": 0.0, "notify_success_rate": 1.0,
    "ingestion_accuracy": 0.99
  }
}
```

The RPC computes `(period|class_key)` cell keys, upserts one `shadow_runs` row per day, and rewrites the day's `shadow_divergences`. Re-runs supersede the previous divergence set.

**Response** `200` — `{ "shadow_run_id": "uuid" }`
**Errors** — `SHADOW_RUN_INVALID`, `SESSION_NOT_FOUND`, `CAPABILITY_DENIED`.

---

## `POST /functions/v1/shadow-divergence-classify`
**Capability:** `shadow.classify`

Classifies a divergence under the ADR-019 G2 taxonomy.

**Request**
```json
{ "divergence_id": "uuid", "category": "v2_bug|v1_bug|ambiguity", "notes": "…" }
```
**Response** `200` — `{ "divergence_id": "...", "category": "..." }`
**Errors** — `SHADOW_DIVERGENCE_NOT_FOUND`, `INVALID_INPUT`.

Cutover requires **zero** unresolved `v2_bug` divergences.

---

## `POST /functions/v1/shadow-summary`
**Capability:** `shadow.read`

Returns the parity rollup (`api_read.v_shadow_parity_summary`) plus a live gate evaluation.

**Request**
```json
{
  "session_id": "uuid",
  "orgunit_id": "uuid",
  "administrator_signoff_ref": "audit_event:abc… | doc:signoff-2026-08"
}
```
Provide `administrator_signoff_ref` only if you want the G6 gate to be evaluated as "pass" in the returned `gates` payload — the summary itself does not persist anything.

**Response**
```json
{
  "session_id": "...",
  "orgunit_id": "...",
  "summary": {
    "school_days": 14, "exact_match_total": 118, "substitution_events_total": 124,
    "divergence_total": 6, "exact_match_rate": 0.9516, "v2_bug_open": 0
  },
  "gates": {
    "G1_ingestion_accuracy": { "pass": true, "measured": 0.984, "threshold": 0.98 },
    "G2_engine_parity": { "pass": true, "exact_match_rate": 0.9516, "threshold": 0.95, "v2_bug_open": 0, "school_days": 14, "substitution_events": 124 },
    "G3_isolation": { "pass": true, "failures": 0 },
    "G4_operational_telemetry": { "pass": true, "gen_p95_seconds": 2.1, "ingest_p95_seconds": 44.0, "err_5xx_rate": 0.0004, "notify_success_rate": 0.998 },
    "G5_readiness": { "pass": true, "pending_items": 0 },
    "G6_administrator_signoff": { "pass": true, "signoff_ref": "audit_event:abc…" }
  }
}
```

---

## `POST /functions/v1/readiness-update`
**Capability:** `readiness.update`

Upserts an item in the operational readiness checklist (ADR-015 §7).

**Request**
```json
{
  "session_id": "uuid",
  "orgunit_id": "uuid",
  "item_key": "admin_training|support_docs|recovery_procedures|monitoring_operational|escalation_contacts",
  "status": "pending|satisfied|waived",
  "evidence_ref": "url or audit id",
  "waiver_reason": "required when status = waived"
}
```
**Response** `200` — `{ "readiness_check_id": "uuid", "status": "..." }`

---

## `POST /functions/v1/cutover-execute`
**Capability:** `cutover.execute`

Attempts cutover for `(orgunit, session)`. The RPC evaluates all six ADR-019 gates in one transaction and refuses on any failure. On success, writes an **immutable** `cutover_records` row and audits `cutover.executed`.

**Request**
```json
{
  "session_id": "uuid",
  "orgunit_id": "uuid",
  "administrator_signoff_ref": "audit_event:abc… (required, non-empty)",
  "shadow_started_at": "2026-07-22T00:00:00Z"
}
```

**Response** `200`
```json
{
  "cutover_record_id": "uuid",
  "post_cutover_window_ends_at": "2026-08-19T09:00:00Z"
}
```

**Errors**
- `CUTOVER_GATES_FAILED` (409) — `details.gates` contains the per-gate JSON so callers can render exactly which floor failed and by how much.
- `SESSION_NOT_FOUND`, `CAPABILITY_DENIED`, `INVALID_INPUT`, `INTERNAL`.

**Immutability contract.** `ops.cutover_records` has a trigger that raises `22023` on any UPDATE that touches any field other than `superseded_by`, and on any DELETE. Corrections are made by writing a new record and pointing the previous one's `superseded_by` at the new id.

---

## Read views

- `api_read.v_shadow_parity_summary` — per `(tenant, session, orgunit)` rollup.
- `api_read.v_cutover_records` — flat view of `ops.cutover_records` for dashboards.

Both are `security_invoker` and inherit RLS from the underlying `ops.*` tables (`platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read')`).

## Threshold configuration

All ADR-019 floors are stored under `platform.app_config` keys prefixed `shadow.threshold.*`. Operators may adjust them without deploying code; the change takes effect on the next gate evaluation. Threshold provenance is preserved because every `cutover_records.gate_results` payload records both the measured value and the threshold in effect at cutover time.
