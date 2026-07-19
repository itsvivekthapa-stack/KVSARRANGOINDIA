---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-006 — v2 fixes the domain model before it fixes tenancy

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)

## Context

v1's core aggregates are informal: teachers are strings inside arrangement rows, "session" is implicit, and "school" is a single hardcoded assumption. Multi-tenancy is the loud requirement for v2, but layering `school_id` onto broken aggregates would multiply the wrongness by the number of schools. The largest source of v1 tech debt (see `TECH_DEBT_REGISTER.md`) is domain shape, not tenancy.

## Decision

v2's foundational work is a corrected domain model **first**, and tenancy is applied on top of it. The core aggregates are:

- **School** — the tenant boundary.
- **AcademicSession** — a versioned time window (e.g. 2026–27) that owns its own timetable, classes, and rosters.
- **Timetable** — belongs to a Session; immutable once published; new versions supersede old ones.
- **Teacher** — a first-class record with designation (PGT/TGT/PRT), subjects, and constraints; no more string matching on names.
- **Class / Section** — owned by a Session.
- **Arrangement** — references Teacher IDs, not names, and is scoped to (School, Session, Date).

Only after these aggregates are stable does `school_id` become the tenant discriminator on every row, together with the OrgUnit model from ADR-008.

## Consequences

**Good**
- Fixes the actual root cause of v1's fragile spots (name-based lookups, hardcoded lists, no session rollover).
- Tenancy becomes a straightforward column-plus-RLS layer once aggregates are correct.
- Session versioning makes year-over-year rollover a normal operation instead of a migration.

**Bad / neutral**
- Longer runway before the first v2 school goes live; we accept this over shipping tenancy on top of broken aggregates.
- Requires a real teacher-import pipeline for every school before cutover.

## Alternatives considered

- **Tenancy-first, domain-later.** Rejected: bakes v1's model shape into 1,200+ tenants and makes later corrections a mass migration.
- **Incremental domain fixes inside v1.** Rejected: v1 is in daily use; large aggregate refactors there are unsafe.
