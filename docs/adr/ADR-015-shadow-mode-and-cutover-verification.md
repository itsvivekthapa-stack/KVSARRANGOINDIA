---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-015 — "Shadow mode" definition and cutover verification criteria

**Date:** 2026-07
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)
**Status:** Accepted (with amendments incorporated 2026-07-19).

## Problem Statement

Both ADR-005 (school-scoped cutover) and ADR-009 (phased pilot) rely on the term "shadow mode" without defining it. Assumption **A2** in the Architecture Validation Report flags this as an informal shared term inside the two most safety-critical ADRs of the v2 set. Without a written definition and pass/fail criteria for shadow mode, "the school passed shadow mode" is a judgement call rather than an evidence-backed decision — which undermines the primary safety mechanism of v2's rollout.

## Decision (proposed)

Define **shadow mode** and its verification criteria as follows:

1. **What shadow mode is.** A time-bounded per-school phase during which v2 is fully wired against the school's data (identity, timetable, teachers, rooms) and generates arrangements in parallel with v1, but v2 is not the source of truth. Teachers continue to consume v1's published arrangements; v2's outputs are visible only to the pilot team and the school administrator.
2. **What shadow mode is not.** It is not a demo, not a staging environment, and not read-only. v2 is operating on that school's real data in real time; the only difference from post-cutover is that publishing to teachers still comes from v1.
3. **Duration.** Minimum two weeks of school-day operation per school. No maximum, but a school in shadow mode for more than six weeks without cutover is escalated as a signal that either v2 or the ingestion contract needs work — shadow mode is not a permanent state.
4. **Pass criteria (all four required before cutover):**
   - **Ingestion accuracy:** ≥ 98% of extracted timetable fields accepted without edit during human confirmation (per ADR-013 metrics), for the school's live inputs.
   - **Engine parity:** For each school day in the shadow window, v2's generated arrangement matches v1's published arrangement on the decisions that matter — assigned substitute, PGT-gate compliance, weekly cap compliance, and Bharti-Pandey-style accessibility rules where applicable. Divergences are triaged as either (a) v2 bug, (b) v1 bug v2 correctly avoids, or (c) legitimate ambiguity. Only category (a) blocks cutover.
   - **Isolation clean:** Zero isolation-test failures against v2 during the window (per ADR-012).
   - **Administrator sign-off:** The school administrator has personally reviewed at least one full week of v2 output and signed off in writing.
5. **Fail behaviour.** If any criterion fails, the school stays in shadow mode and v1 remains the source of truth. Failing shadow mode is a normal outcome, not an incident.
6. **Cutover as the exit.** Cutover is the single, logged operation that flips the school from "v2 in shadow" to "v2 as source of truth" and freezes v1 read-only for that school (per ADR-005). There is no partial cutover. There is no rollback path other than restoring from the frozen v1 snapshot, which is treated as a Sev-1 recovery, not a routine option.

## Amendments (2026-07-19)

7. **Operational readiness validation.** In addition to the four technical pass criteria, cutover requires an operational readiness checklist per school: administrator training completed, support documentation available and linked, recovery procedures documented, monitoring and alerting operational, and responsible on-call and escalation contacts confirmed. A technically correct system is not necessarily operationally ready; both gates must pass.
8. **Monitoring during shadow mode.** Shadow mode continuously collects operational telemetry alongside functional parity: ingestion latency, arrangement-generation time, validation failure counts, human correction rates, system error rates, and performance metrics. Shadow mode validates operational behaviour, not just functional correctness.
9. **Exception handling and evidence-driven duration.** The two-week minimum is a floor, not a ceiling. If the shadow window coincides with holidays, examinations, emergency timetable changes, or other exceptional situations that prevent meaningful operational evidence from being collected, the window is extended until representative evidence exists. Duration is evidence-driven, not calendar-driven; the six-week escalation threshold triggers review, not automatic cutover or failure.
10. **Cutover Verification Record.** Every successful cutover generates a permanent, immutable Cutover Verification Record containing: school (OrgUnit), AcademicSession, shadow-period start and end, validation metrics (ingestion accuracy, parity divergence taxonomy counts, isolation-test results, operational telemetry summary), administrator sign-off reference, system version, cutover timestamp, and responsible operator identity. This record is the permanent audit artifact proving the migration satisfied the required criteria and is retained for the life of the tenant.
11. **Post-cutover observation window.** For a defined period immediately after cutover (default: two school weeks), monitoring is elevated and any critical issue is treated with raised priority and faster response SLOs. This is explicitly not a rollback phase — it is an operational verification phase confirming successful production adoption. Exit from the observation window is logged.
12. **Future reusability as a platform capability.** Shadow mode is defined as a reusable deployment strategy, not a one-time v1 → v2 tool. The same framework — parallel operation, telemetry, pass criteria, operational readiness, Verification Record, observation window — applies to future high-risk migrations, major AI-model or prompt changes, engine rewrites, and other architectural transitions. Shadow mode is a platform capability.

## Alternatives Considered

- **Skip shadow mode; cut over directly after a short UAT.** Rejected: undoes the primary safety mechanism of v2's rollout (ADR-009 Risk R3), and gives no evidence-based basis for the cutover decision.
- **Shadow mode as read-only demo.** Rejected: cannot detect real-world ingestion or engine issues if v2 is not actually processing the school's live inputs.
- **Confidence-threshold auto-graduation from shadow.** Rejected for the same reason ADR-013 rejects auto-accept: a confidently wrong parity match is worse than a flagged one.
- **Global pass criteria applied uniformly.** Rejected: schools differ. The criteria are per-school; a school that has never had a substitution during the window cannot claim engine parity on substitutions.

## Trade-offs

**Good**
- Cutover becomes an evidence-backed decision, not a vibe.
- Divergences are triaged with a clear taxonomy, which produces useful debt (v2 bug list) and useful discoveries (v1 bug list).
- Shadow mode is bounded, which prevents "we've been shadowing forever" as a passive failure mode.

**Bad / neutral**
- Requires v1 and v2 to run in parallel per school for at least two weeks. Operationally cheap under ADR-010 (same cluster), but not free.
- The parity comparison surface is real engineering work. It is also the artifact that lets us defend the cutover decision — worth the cost.

## Long-term Implications

- Establishes "shadow before cutover" as the pattern for any future major behaviour change, not just v1 → v2. Reusable safety mechanism.
- Anchors the ADR-009 pilot success gate in numbers (accuracy %, parity divergence categories) rather than intuition.
- Reinforces that cutover per school is a one-way operation, per ADR-005 (I1). Removes ambiguity from the most irreversible action in v2's rollout.

## Migration Impact

- v1 is unaffected during a school's shadow window — it continues to be the source of truth until cutover.
- v2 needs a shadow-mode readout surface (parity diffs, ingestion metrics) that is part of the pilot toolkit. This is a build item the pilot cohort depends on.

## Why this ADR is required before schema design

The parity-comparison and readout surfaces need somewhere to live — likely persistent tables tied to session and OrgUnit. Whether those are v2 tables, pilot-only tables, or ephemeral computations is a design decision that cannot be made until shadow mode is defined. It also removes an informal term from ADR-005 and ADR-009, which currently both lean on it.

## References

- ADR-005 (school-scoped cutover, I1), ADR-009 (pilot), ADR-012 (isolation contract), ADR-013 (ingestion contract).
- Validation Report §2 A2, §3 G1/G4 (indirect), §5 I1.
