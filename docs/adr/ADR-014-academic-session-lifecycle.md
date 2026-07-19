---
Status: Proposed
Version: 0.1
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-014 — AcademicSession lifecycle and rollover

**Date:** 2026-07
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)
**Status:** Proposed — pending explicit approval before it becomes authoritative.

## Problem Statement

ADR-006 introduces `AcademicSession` as a core v2 aggregate but does not define its lifecycle: when a session starts, when it ends, what happens to rosters and timetables at rollover, and how in-flight arrangements are treated when a session boundary is crossed. Gap **G5** in the Architecture Validation Report flags this as blocking: every other aggregate (Teacher assignments, Timetable, Arrangement) is scoped to a session, so the session's lifecycle is the temporal spine of the entire domain. Assumption **A5** — session scope (per-school vs global) — must also be resolved here.

## Decision (proposed)

Adopt a per-school session lifecycle with explicit rollover semantics:

1. **AcademicSession is per-school, not global.** Each school owns its own session records under its OrgUnit. Session labels (e.g. "2026–27") are conventions, not shared identifiers. This resolves A5 in the direction that matches how KVS actually operates during real transitions (start dates vary; a global session would force a fiction that hurts data quality).
2. **A session has four states: `draft`, `active`, `closing`, `archived`.** Only one session per school is `active` at a time. `closing` is a bounded window during which the next session can be prepared in parallel without touching the active one.
3. **Timetables and teacher assignments are always scoped to a session.** They are never edited in-place across sessions; a new session gets its own timetable (typically seeded by copying the previous, then edited via the ingestion contract from ADR-013 or manually).
4. **Rollover is an explicit, auditable operation, not an implicit date crossing.** A school administrator triggers rollover: the active session moves to `closing`, the prepared draft moves to `active`, and the transition timestamp is recorded. There is no cron that flips sessions silently at midnight on April 1.
5. **In-flight arrangements do not cross session boundaries.** An arrangement belongs to exactly one session (the one active when it was created). At rollover, in-flight arrangements in the closing session are finalised or explicitly abandoned; they do not migrate. Historical arrangements remain queryable in their original session context.
6. **Archived sessions are read-only.** Once archived, a session's timetable, roster, and arrangements cannot be edited — only read for reporting and audit. Corrections to archived data require an explicit, logged administrative action (out of scope for this ADR; deferred to ADR-016 on data lifecycle).

## Alternatives Considered

- **Global session shared across all schools.** Rejected: forces the same start/end dates everywhere; KVS reality has staggered starts and mid-year exceptions. Global sessions also force a national coordination event for something that is intrinsically local.
- **Implicit rollover based on calendar dates.** Rejected: silent state changes are the exact class of bug the deterministic-core principle (ADR-007) exists to prevent.
- **Single mutable timetable per school, versioned by session tag.** Rejected: makes "what did the timetable look like on this date" a reconstruction problem instead of a lookup, and complicates the ingestion contract (ADR-013).
- **Allow arrangements to migrate across sessions.** Rejected: teachers, class sections, and rooms can all change at rollover; migrating in-flight arrangements would silently rewrite their meaning.

## Trade-offs

**Good**
- Historical data is exactly reproducible per session.
- Rollover is a deliberate, observable event — easy to audit, easy to test.
- Per-school scoping matches KVS reality and avoids fake coordination.

**Bad / neutral**
- Rollover is a real operational step schools must perform. Mitigated by making the UI unambiguous and by seeding the next session from the previous.
- "Which session am I looking at?" becomes a UI concern the app must handle explicitly. This is intentional — the alternative is silent time travel.

## Long-term Implications

- Session becomes a mandatory join key for almost every operational query. The schema must make this cheap.
- Establishes archival as a first-class state, not an afterthought — feeds ADR-016 (retention/export/deletion) when written.
- Reinforces ADR-011: some role types (e.g. `school_administrator`) can trigger rollover; others cannot. The role model must express this.

## Migration Impact

- v1 has no explicit session concept; its data implicitly belongs to whatever session is active at cutover time. At cutover, v1 data is anchored to a single v2 `AcademicSession` at that school (session state: `active`). Frozen v1 archives retain their v1 shape and are not retroactively restructured into multiple sessions.
- Existing v1 arrangements do not migrate as in-flight items; they are imported as historical records under the school's initial v2 session.

## Why this ADR is required before schema design

Session is the temporal parent of Timetable, TeacherAssignment, and Arrangement. Designing any of those aggregates without a fixed session lifecycle risks either (a) baking dates directly into rows and losing the rollover story, or (b) building session semantics implicitly in code — the exact anti-pattern ADR-007 forbids.

## References

- ADR-006 (domain-first), ADR-007 (deterministic core), ADR-008 (OrgUnit), ADR-011 (roles).
- Validation Report §3 G5, §2 A5.
