---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-009 — Phased pilot (3–5 schools) before national rollout

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)

## Context

Going from one school to 1,200+ in a single release is the fastest way to discover expensive bugs on the worst possible day. The riskiest components at scale are not the deterministic engine (well covered by tests) but the ingestion pipeline, the OrgUnit governance model, and the operational load of onboarding — none of which can be honestly stress-tested with one school's data.

## Decision

v2 ships in a strict pilot phase before any nationwide invitation:

- **v2.0 pilot cohort: 3–5 schools**, chosen to cover meaningful variance (different timetable formats, different staff sizes, at least one non-Delhi region if possible).
- Pilot success criteria are defined in writing before the pilot starts and include: ingestion accuracy, engine parity vs. v1 output during shadow mode, teacher-visible reliability over a defined window, and administrator satisfaction.
- No school outside the pilot cohort receives v2 access until the pilot criteria are met.
- Expansion after the pilot is **staged in cohorts**, not opened as a public signup.

## Consequences

**Good**
- Ingestion, governance, and onboarding pain surface at a size we can actually respond to.
- Failure at pilot scale is a story we can recover from; failure at national scale is not.
- Establishes an evidence base for the next cohort's expectations.

**Bad / neutral**
- Slower perceived time-to-national — accepted as the cost of not shipping a fragile national system.
- Requires explicit, written pilot criteria; we accept the discipline.

## Alternatives considered

- **Open beta / national invite from day one of v2.** Rejected: unrecoverable failure mode on a daily-critical tool.
- **Single-school pilot.** Rejected: too little variance to trust the ingestion pipeline.
