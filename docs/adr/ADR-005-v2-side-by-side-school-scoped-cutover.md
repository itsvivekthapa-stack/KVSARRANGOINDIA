---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-005 — v2 rollout is side-by-side and school-scoped, with v1 frozen read-only after cutover

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)

## Context

Version 2 introduces multi-tenancy, first-class Teacher records, versioned academic sessions, and a redesigned arrangement engine. v1 is already the daily operational tool of a live school. An in-place migration of live tables would risk irrecoverable data loss on a system teachers depend on every morning. We also cannot assume every school moves at the same pace — some will pilot v2, others will keep using v1 for months.

## Decision

Build v2 as a **separate schema and separate application surface** running alongside v1 on the same platform. Cutover is performed **one school at a time**:

1. School X is imported into v2 in shadow mode (v2 reads v1 data, produces arrangements, but does not serve teachers).
2. Once v2 output matches v1 for a defined verification window, School X is switched to v2 as its primary system.
3. **After cutover, School X's v1 data is frozen read-only** — no writes, no edits, no republishes. v1 remains available purely as a historical archive for that school.
4. Other schools continue on v1 unaffected until their own cutover.

v1 and v2 are never both writable for the same school at the same time.

## Consequences

**Good**
- No live-data corruption risk from in-place schema surgery.
- Each school gets an isolated, reversible cutover window.
- v1 stays operational for un-migrated schools indefinitely.
- Historical arrangements remain queryable after migration.

**Bad / neutral**
- Two codebases and two schemas run in parallel during the migration window (months, not weeks).
- Bug fixes to shared logic during the window must be evaluated against both surfaces; we accept this cost.
- Read-only v1 still consumes storage; acceptable given Postgres pricing.

## Alternatives considered

- **In-place migration of v1 tables.** Rejected: single mistake blocks the next morning's arrangement.
- **Hard cutover for all schools on one date.** Rejected: no rollback story, and impossible to coordinate nationally.
- **Keep v1 writable in parallel with v2.** Rejected: dual-write reconciliation is a known category of long-lived bugs we refuse to own.
