---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-004 — Weekly substitution caps and ledger

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)

## Context

Without a cap, the arrangement engine happily assigns the same free teacher day after day because they are always the "best" match on availability alone. Teachers noticed and complained: fairness matters more than pure optimality, especially in a school where the same faces get burned out on substitution duty.

## Decision

Track substitutions in a **weekly ledger** (`weekly_sub_ledger`) with a rolled-up counter table (`weekly_sub_count`) keyed by `(teacher, week_start)`. The generator applies a **descending score penalty** proportional to the current week's count so under-used teachers rise to the top. Publish and draft-publish paths both call `apply_weekly_sub_counts(date, entries)`.

A **reset RPC** (`reset_weekly_sub_counts`) lets the Primary Administrator zero out a teacher's week if a mis-assignment was rolled back.

## Consequences

**Good**
- Substitution load spreads across the eligible pool naturally, without any hard cap that would fail on high-absence days.
- Ledger is append-only, so audits are straightforward.
- Reset RPC handles the "we un-published that arrangement" case cleanly.

**Bad / neutral**
- Two tables (ledger + count) instead of one — a minor consistency risk if a future writer forgets the ledger. Enforced by only two call sites (Upload + publish-draft).
- Weeks are Monday-based in local time; days off around week boundaries need care during generator edits.

## Alternatives considered

- **Hard cap** ("no more than N substitutions per week per teacher") — brittle on days when many teachers are absent. Rejected.
- **Global counter only** — resets never, drifts forever, unfair to newer teachers. Rejected.
- **In-memory tracking only** — loses state across deploys and multi-admin sessions. Rejected.
