---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-20
Owner: KVS ARRANGO Engineering
Depends on: ADR-005, ADR-009, ADR-012, ADR-015
---

# ADR-019 — Shadow-mode parity metric thresholds

**Date:** 2026-07-20
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product), Lead Software Engineer
**Status:** Accepted

## Problem Statement

ADR-015 defines *what* shadow mode is and enumerates the four qualitative pass criteria (ingestion accuracy, engine parity, isolation, administrator sign-off). It does **not** define the numeric thresholds, statistical minima, or the divergence taxonomy that the M10 parity harness must implement. Without those numbers, "shadow mode passed" is still a judgement call at the harness level, which contradicts ADR-015's evidence-first principle. The M10 milestone cannot ship deterministic pass/fail gating until this ADR ratifies the numbers.

## Decision

The M10 parity harness applies the following gates per (OrgUnit, AcademicSession) shadow window. **All gates must pass simultaneously** for the "Cutover Ready" status to be issued. Any single failing gate keeps the school in shadow.

### G1 — Ingestion accuracy gate (from ADR-015 §4a)

- **Threshold:** ≥ **98%** of extracted timetable fields accepted without edit during human confirmation, measured over the entire shadow window.
- **Minimum sample:** at least **one full timetable import** covering all weekdays present in the session.
- **Source:** aggregated from `ingestion.validation_findings` and `ingestion.promotions` for the target OrgUnit and session.

### G2 — Engine parity gate (per school-day)

Parity is computed cell-by-cell between v1's published arrangement and v2's shadow arrangement. A cell is the tuple `(arrangement_date, period, class_key)`. Two cells match when the assigned substitute teacher id is identical and both mark the cell as "assigned" (or both as "no substitute needed").

- **Exact-match rate:** ≥ **95%** of comparable cells match across the shadow window.
- **Divergence taxonomy:** every mismatch is classified into exactly one of:
  - `v2_bug` — v2 produced an incorrect result that v1 got right.
  - `v1_bug` — v1's published result was wrong and v2 correctly avoided it.
  - `ambiguity` — both results are defensible under the current rules (typically ties broken differently).
- **Blocking rule:** **zero unresolved `v2_bug` divergences** may remain at cutover time. `v1_bug` and `ambiguity` are informational and do not block.
- **Minimum sample:** ≥ **10 school-days** with at least one substitution event, or the full session length if shorter, whichever is greater.
- **Statistical guard:** if fewer than 20 substitution events occurred in the window, the exact-match rate is reported but the gate defers to the human-review divergence taxonomy — a v2_bug found in a small sample still blocks; a high exact-match rate on a small sample does not automatically pass.

### G3 — Isolation gate (from ADR-012 / ADR-015 §4c)

- **Threshold:** **zero** isolation-test failures against v2 during the entire shadow window.
- **Source:** the RLS contract test suite runs at least once per school-day; failures are logged to `audit.events` with `event_type='isolation.test_failed'`.
- **Blocking rule:** even one failure resets the shadow clock and requires investigation before re-entry.

### G4 — Operational telemetry gate

Introduced by ADR-015 §8 (monitoring during shadow mode); this ADR sets the numeric floors.

- **Arrangement generation p95:** ≤ **5 seconds** per school-day, measured across the window.
- **Unhandled 5xx rate:** ≤ **0.1%** of v2 requests during the window.
- **Ingestion end-to-end p95:** ≤ **60 seconds** per artifact.
- **Notification enqueue success rate:** ≥ **99.5%** of publish operations.
- **Blocking rule:** any single metric outside its floor blocks G4 until the window collects two additional consecutive school-days above the floor.

### G5 — Operational readiness checklist (from ADR-015 §7)

A per-school checklist stored in `ops.readiness_checks`. Each item is either `pending`, `satisfied`, or `waived` (with reason). All items must be `satisfied` or explicitly `waived` for G5 to pass:

1. Administrator training completed (evidence: session log or attendance record).
2. Support documentation linked and accessible.
3. Recovery procedures documented and rehearsed at least once.
4. Monitoring and alerting operational (evidence: sample alert firing).
5. On-call and escalation contacts confirmed.

### G6 — Administrator sign-off (from ADR-015 §4d)

- **Threshold:** the school's Primary Administrator has recorded a written sign-off referencing the parity summary produced by the harness.
- **Source:** `ops.cutover_records.administrator_signoff_ref` (a non-null pointer, e.g. an audit event id or document reference).

## Cutover Verification Record

At the moment cutover is executed, the harness assembles an immutable `ops.cutover_records` row containing at minimum:

- `orgunit_id`, `session_id`, `shadow_started_at`, `shadow_ended_at`
- `gate_results` (JSONB) — per-gate pass/fail + measured values
- `divergence_taxonomy_counts` — `{v2_bug, v1_bug, ambiguity}`
- `operational_telemetry_summary` — measured p95s and error rates
- `administrator_signoff_ref`
- `system_version`, `renderer_version` (from `platform.app_config`)
- `cutover_at`, `operator_person_id`, `operator_role_key`
- `post_cutover_window_ends_at` (default: cutover + 14 school-days per ADR-015 §11)

The record is append-only. Corrections generate a new record referencing the prior one via `superseded_by`.

## Alternatives Considered

- **Softer parity threshold (e.g. 90%).** Rejected: substitution-quality regressions are highly visible to teachers; the safety margin over v1 must be evident.
- **Auto-pass on threshold without divergence classification.** Rejected — ADR-013's "confidence is informational, not authoritative" principle applies equally here.
- **Single composite score.** Rejected: hides which gate failed and makes remediation ambiguous.
- **No numeric floors on telemetry (G4 qualitative only).** Rejected: ADR-015 §8 explicitly requires operational validation; without floors that requirement is unenforceable.

## Trade-offs

**Good**
- Every cutover produces a defensible, numeric artifact.
- The taxonomy of divergences becomes engineering input (`v2_bug` list) and product input (`v1_bug` list) rather than being lost.
- Small-sample guard prevents false pass on unusually quiet windows.

**Bad / neutral**
- The G2 minimum-sample rule can extend windows beyond two weeks when substitutions are rare. That is a feature, not a bug — ADR-015 §9 already anticipates evidence-driven duration.
- The harness must reconcile v1 (external) and v2 (native) representations, which is real engineering work; captured in M10 scope.

## Implications

- Adds four `ops.*` tables and one set of SECURITY DEFINER RPCs; no changes to any prior schema.
- Adds one `platform.app_config` key namespace: `shadow.threshold.*`, so operators can tune floors without a code change (initial values from this ADR).
- Introduces two new capabilities: `shadow.record` (operator-owned) and `cutover.execute` (Primary Administrator + operator, subject to future dual-actor policy).

## Migration Impact

- No impact on production v1. All state lives in v2's `ops` schema.
- Post-cutover, the record itself is the source of truth for "when did school X cut over"; downstream systems (billing, reporting) should read from `ops.cutover_records`.

## References

- ADR-005 (school-scoped cutover), ADR-009 (phased pilot), ADR-012 (tenant isolation), ADR-015 (shadow mode definition).
- PHASE-5-IMPLEMENTATION-PLAN §17 (Deferred Decisions — ADR-019).
