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
| [ADR-005](./ADR-005-v2-side-by-side-school-scoped-cutover.md) | v2 side-by-side, school-scoped cutover; v1 frozen read-only | Accepted |
| [ADR-006](./ADR-006-v2-domain-first-before-tenancy.md) | v2 fixes the domain model before tenancy | Accepted |
| [ADR-007](./ADR-007-deterministic-core-ai-at-edges.md) | Deterministic arrangement core; AI only at the edges | Accepted |
| [ADR-008](./ADR-008-flexible-org-tree-without-hardcoded-encoding.md) | Flexible OrgUnit tree; encoding deferred to evidence | Accepted |
| [ADR-009](./ADR-009-phased-pilot-before-national-rollout.md) | Phased 3–5 school pilot before national rollout | Accepted |
| [ADR-010](./ADR-010-boring-infrastructure-for-v2.md) | Keep infrastructure boring for v2 | Accepted |
| [ADR-011](./ADR-011-v2-identity-and-orgunit-permissions.md) | v2 identity, roles, and OrgUnit-scoped permissions | Proposed |
| [ADR-012](./ADR-012-tenant-isolation-contract.md) | Tenant isolation contract and RLS discipline | Accepted |
| [ADR-013](./ADR-013-ingestion-contract.md) | Ingestion contract between AI and the deterministic core | Proposed |
| [ADR-014](./ADR-014-academic-session-lifecycle.md) | AcademicSession lifecycle and rollover | Proposed |
| [ADR-015](./ADR-015-shadow-mode-and-cutover-verification.md) | Shadow-mode definition and cutover verification criteria | Proposed |

## When to write a new ADR

Write one whenever a decision meets **any** of these:
- Hard to reverse (schema shape, hosting provider, auth model, tenancy model).
- Cross-cuts more than one module.
- Trades off two reasonable options and the loser will keep looking attractive later.
- A future contributor would predictably ask "why did we do it this way?"

Do **not** write ADRs for library upgrades, small refactors, or UI polish.
