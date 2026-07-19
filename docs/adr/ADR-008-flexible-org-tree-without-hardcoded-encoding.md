---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-008 — Flexible OrgUnit tree; encoding chosen for safety, not committed upfront

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)

## Context

KVS is organised as a hierarchy (national → region → cluster → school), but the actual shape changes over time: regions get split, clusters get renamed, schools get reassigned. A rigid, hardcoded hierarchy (fixed columns for `region_id`, `cluster_id`, etc.) will not survive the first reorganisation. At the same time, the specific tree encoding — adjacency list, materialised path, `ltree`, closure table — has real operational trade-offs (query cost, move cost, referential integrity) that we should not lock in before we have real query patterns.

## Decision

- Model the org hierarchy as an **OrgUnit tree** with typed nodes (`national`, `region`, `cluster`, `school`, and future types), where every school belongs to exactly one OrgUnit and every OrgUnit optionally has a parent.
- Governance permissions, reporting scopes, and rollups are always expressed against OrgUnit subtrees, never against a fixed set of hierarchy columns.
- **The internal encoding of the tree is deliberately not fixed by this ADR.** During v2 foundational work we will pick between adjacency list, materialised path, `ltree`, or closure table based on:
  - actual read/write patterns observed in the pilot,
  - Postgres-native support and RLS ergonomics,
  - cost of moving a subtree (schools getting reassigned).
- Whichever encoding is chosen will be documented in a follow-up ADR and hidden behind repository functions so the rest of the code depends on the OrgUnit abstraction, not on the storage shape.

## Consequences

**Good**
- Reorganisations are a data change, not a schema migration.
- Governance queries (e.g. "all arrangements across Region X this month") have one canonical shape.
- Encoding decision is made with evidence, not guessed on day one.

**Bad / neutral**
- Adds one indirection between "school" and "who governs it."
- The encoding follow-up ADR is a real deliverable we owe before v2 goes multi-region.

## Alternatives considered

- **Hardcoded columns per level** (`region_id`, `cluster_id`, …). Rejected: brittle to reorganisation, wrong for schools that don't fit the assumed shape.
- **Committing to `ltree` now.** Rejected: premature; we lack the query evidence to defend it, and it complicates RLS.
- **Committing to a closure table now.** Rejected: same reason; write amplification is real and we haven't measured our tree churn yet.
