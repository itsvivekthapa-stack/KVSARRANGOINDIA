---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# Architecture Decision Records (ADRs)

Short, immutable records of the **why** behind long-term engineering choices. New context does not rewrite an old ADR — it supersedes it with a new one.

## Format

Every ADR follows the same shape:

```
Status: Accepted | Superseded by ADR-XXX | Deprecated
Date: YYYY-MM-DD
Deciders: <names / roles>
Context:  what forced the decision
Decision: what we picked
Consequences: good, bad, and neutral outcomes
Alternatives considered: what we rejected and why
```

## Index

| ID | Title | Status |
|----|-------|--------|
| [ADR-001](./ADR-001-firebase-hosting.md) | Firebase Hosting for the static frontend | Accepted |
| [ADR-002](./ADR-002-lovable-cloud-backend.md) | Lovable Cloud as the sole backend | Accepted |
| [ADR-003](./ADR-003-draft-arrangement-workflow.md) | Draft-then-publish workflow for edits | Accepted |
| [ADR-004](./ADR-004-weekly-substitution-caps.md) | Weekly substitution caps and ledger | Accepted |

## When to write a new ADR

Write one whenever a decision meets **any** of these:
- Hard to reverse (schema shape, hosting provider, auth model, tenancy model).
- Cross-cuts more than one module.
- Trades off two reasonable options and the loser will keep looking attractive later.
- A future contributor would predictably ask "why did we do it this way?"

Do **not** write ADRs for library upgrades, small refactors, or UI polish.
