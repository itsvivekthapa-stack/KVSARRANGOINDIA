---
Status: Final
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# Architecture Completion Report — KVS ARRANGO Version 2

**Date:** 2026-07-19
**Prepared for:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)
**Scope:** Foundational architecture phase for Version 2, ADR-005 through ADR-015.
**Purpose:** Confirm whether v2 is ready to transition into the Database Design phase.

---

## 1. Executive Summary

The foundational architecture phase for KVS ARRANGO Version 2 is **complete**. Fifteen ADRs — eleven of them written specifically for v2 (ADR-005 through ADR-015) — now form an internally consistent, evidence-backed decision set covering rollout strategy, domain sequencing, engine boundaries, organisational modelling, pilot discipline, infrastructure posture, identity and permissions, tenant isolation, AI-to-core ingestion, temporal lifecycle, and cutover verification.

Every ADR has been reviewed, amended where required, and moved to **Accepted**. No critical architectural blockers remain. Version 2 is ready to transition into **Database Design**.

## 2. Foundational ADR Set

| ID | Title | Status | Role in v2 |
|----|-------|--------|------------|
| ADR-005 | Side-by-side, school-scoped cutover; v1 frozen read-only | Accepted | Rollout model |
| ADR-006 | Domain-first before tenancy | Accepted | Sequencing |
| ADR-007 | Deterministic core; AI only at the edges | Accepted | Engine boundary |
| ADR-008 | Flexible OrgUnit tree; encoding deferred to evidence | Accepted | Org modelling |
| ADR-009 | Phased 3–5 school pilot before national rollout | Accepted | Risk containment |
| ADR-010 | Boring infrastructure for v2 | Accepted | Platform posture |
| ADR-011 | v2 identity, roles, and OrgUnit-scoped permissions | Accepted | AuthZ model |
| ADR-012 | Tenant isolation contract and RLS discipline | Accepted | Data safety |
| ADR-013 | Ingestion contract between AI and the deterministic core | Accepted | AI boundary |
| ADR-014 | AcademicSession lifecycle and rollover | Accepted | Temporal model |
| ADR-015 | Shadow-mode definition and cutover verification criteria | Accepted | Deployment gate |

ADR-001 through ADR-004 remain in force as inherited v1 decisions and are consistent with the v2 set.

## 3. Consistency Check

The ADR set has been checked pairwise for contradictions and reinforcing dependencies. Key alignments:

- **Rollout ↔ Verification.** ADR-005 (per-school cutover, v1 frozen) and ADR-015 (shadow-mode pass criteria + Cutover Verification Record) now share a single vocabulary. The informal term "shadow mode" flagged in the Architecture Validation Report (§2 A2) is resolved.
- **Domain ↔ Tenancy.** ADR-006 (domain-first) is respected by ADR-011, ADR-012, and ADR-014: identity, isolation, and session lifecycle are modelled without leaking tenancy concerns into the domain aggregates.
- **Engine ↔ AI.** ADR-007 (deterministic core) and ADR-013 (ingestion contract) form a clean boundary: `IngestionCandidate` is explicitly a temporary interchange model, confidence is informational, and provider independence is enforced. The deterministic core owns canonical entities.
- **Isolation ↔ Everything.** ADR-012 (tenant isolation) applies uniformly to ADR-013 ingestion paths, ADR-014 sessions, and ADR-015 shadow-mode telemetry. No privileged bypass exists for "internal" services.
- **Sessions ↔ Cutover.** ADR-014 (session lifecycle) and ADR-015 (cutover) agree on immutability semantics: archived sessions and post-cutover v1 snapshots are both logically immutable, with audited administrative recovery as the sole exception.
- **Pilot ↔ Verification.** ADR-009 pilot success gates are now anchored in ADR-015's numeric pass criteria and Cutover Verification Record, replacing intuition with evidence.

No pairwise contradictions were identified.

## 4. Blocker Assessment

No critical architectural blockers remain for entering Database Design. Specifically:

- Tenancy model is defined (ADR-011, ADR-012) — schema can declare tenant/OrgUnit columns and RLS from day one.
- Domain aggregates are stable in intent (ADR-006, ADR-007, ADR-014) — tables can be modelled around canonical entities, not around AI or tenancy artefacts.
- Temporal scope is defined (ADR-014) — session_id becomes a first-class join key.
- AI boundary is defined (ADR-013) — `IngestionCandidate` and validation-stage tables are scoped as interchange, not domain.
- Deployment gates are defined (ADR-015) — shadow-mode telemetry, parity readout, and Cutover Verification Record have known persistence needs.

Open items (non-blocking, tracked for the Database Design phase, not for foundational architecture):

- Exact OrgUnit encoding remains deferred pending pilot evidence (ADR-008, intentional).
- Concrete resolver implementation for RLS (ADR-012 §5) is a Database Design and performance-engineering task.
- Exact shape of the Cutover Verification Record table (ADR-015 §10) is a Database Design task.
- Rollback-window duration and administrative-correction table shape (ADR-014 §1, §3) are Database Design tasks.

These are downstream design decisions, not foundational gaps.

## 5. Amendments Integration Summary

Every ADR from ADR-011 through ADR-015 was approved with amendments during review. All amendments have been incorporated into the authoritative files and each ADR has been moved to **Accepted**. The amendments strengthened: defense-in-depth authorisation, break-glass auditing, explicit tenant context propagation, expanded security testing, resolver as critical infrastructure, no-privileged-bypass for integrations (ADR-012); interchange-only `IngestionCandidate`, advisory-only confidence, deterministic validation gate, provider independence, no runtime learning, explicit version handling (ADR-013); rollback window, session-health validation, historical immutability via supplemental records, session independence, calendar flexibility, operational visibility (ADR-014); operational readiness checklist, continuous shadow telemetry, evidence-driven duration, permanent Cutover Verification Record, post-cutover observation window, shadow-mode as reusable platform capability (ADR-015).

## 6. Readiness Statement

- The foundational architecture is **complete**.
- The ADR set is **internally consistent**.
- **No critical architectural blockers remain.**
- Version 2 is **ready to transition into the Database Design phase.**

No additional foundational ADRs will be proposed automatically. Further ADRs will be written only when a decision meets the ADR-worthy criteria in `docs/adr/README.md` — typically triggered during Database Design, pilot findings, or a supersession event.

## 7. Recommended Next Phase

Database Design, sequenced as:

1. Canonical domain schema (per ADR-006, ADR-007, ADR-014).
2. Tenancy and RLS baseline (per ADR-011, ADR-012), including the resolver.
3. Ingestion interchange tables and validation-stage tables (per ADR-013).
4. Session and rollover tables, including supplemental-correction records (per ADR-014).
5. Shadow-mode telemetry, parity readout, and Cutover Verification Record tables (per ADR-015).

## 8. References

- `docs/adr/ADR-005` through `docs/adr/ADR-015`.
- `docs/adr/README.md` (ADR index).
- Architecture Validation Report (assumptions A2, gaps G1/G4, invariants I1).
