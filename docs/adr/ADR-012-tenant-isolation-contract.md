---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-012 — Tenant isolation contract and RLS discipline

**Date:** 2026-07
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)
**Status:** Accepted (2026-07-19) with the six amendments in §"Amendments" below folded into the contract.

## Problem Statement

ADR-010 commits v2 to shared-schema multi-tenancy with Postgres RLS as the isolation mechanism, but names no contract: what exactly must not leak, how do we know it doesn't, what counts as an isolation failure, and what happens when one is found. In a national deployment, "trust me, we wrote a policy" is not a defensible posture. Gap **G2** in the Architecture Validation Report identifies this as blocking: without a stated contract, every table added in v2 will re-litigate isolation ad hoc and the first incident will have no defined response.

## Decision (proposed)

Adopt a written **Tenant Isolation Contract** with four clauses. Every tenant-bearing table in v2 must satisfy all four; any table that does not is not allowed to store tenant data.

1. **Every tenant-bearing row is anchored to exactly one OrgUnit** via a non-nullable `orgunit_id` (typically a school node). Cross-tenant references are disallowed; if a legitimate cross-tenant relationship exists, it is modelled as a governance grant (ADR-011), not as a foreign key across tenants.
2. **RLS is on, default-deny, and every policy names the ADR-011 resolver.** No table relies on "we filter in application code." No policy hand-writes tenancy logic — all tenancy checks go through the resolver so a single change updates every policy's behaviour.
3. **Platform operators are the only cross-tenant readers, and every cross-tenant read is logged.** `platform_operator` access is not silent: it produces an audit event with principal, table, orgunit, and reason. Operator access is a break-glass surface, not a daily workflow.
4. **Isolation is a test artifact, not a review artifact.** A tenant-isolation test suite runs in CI and asserts, for every tenant-bearing table, that (a) a principal with a role only at OrgUnit A cannot read/write rows anchored to OrgUnit B, (b) a principal with no role cannot read anything, (c) a governor at a parent node can read the subtree and nothing outside it. Adding a new tenant-bearing table without adding its isolation tests fails CI.

An **isolation failure** is defined as: any query, from any surface (client, edge function, RPC), that returns or mutates a row anchored to an OrgUnit the caller does not have a resolved role at or above. On detection, the operational response is: freeze writes to the affected table, snapshot logs, notify the owner, and treat as a Sev-1 until scope is bounded.

## Alternatives Considered

- **Database-per-tenant.** Rejected by ADR-010 already; re-noted here because it is the strongest possible isolation and we are explicitly not choosing it. The contract above is what we owe in exchange.
- **Schema-per-tenant.** Rejected: same operational cost at 1,200+ schools, no meaningful safety gain over disciplined RLS.
- **Application-layer filtering.** Rejected: one forgotten `where orgunit_id = ?` becomes a cross-tenant leak. The database must be the enforcement point.
- **Trust code review and skip the CI test suite.** Rejected: review does not scale to a national deployment; regressions are inevitable without an automated gate.

## Trade-offs

**Good**
- Every tenant table has the same shape and the same review checklist.
- Isolation regressions fail in CI, not in production.
- Operator access is auditable, which is a hard requirement for a government-adjacent deployment.

**Bad / neutral**
- Every new tenant table costs one migration + one isolation test file. Deliberate friction; the alternative is the friction of an incident.
- Contract clause 1 forbids some convenient shortcuts (e.g. tables that "belong to a user, not a school"). Those get modelled explicitly rather than sneaked in.

## Long-term Implications

- Fixes the shape of every future tenant table: `orgunit_id NOT NULL` + policies calling the resolver + isolation tests. This is the single most reused pattern in v2.
- Sets the operator-access model early. Retrofitting audit onto operator access after a year of silent cross-tenant reads would be painful and politically bad.
- Creates a hard dependency on ADR-011 being correct — if the resolver is wrong, every policy is wrong. Accepted, and mitigated by keeping the resolver small.

## Migration Impact

- No impact on v1 (v1 is single-tenant; contract does not apply retroactively).
- Frozen v1 archives (per ADR-005) are read-only and out of scope for the contract; they are not tenant-bearing in the v2 sense.
- At cutover, every table a school's data lands in must already satisfy the contract. This is a build-order constraint, not a data migration.

## Why this ADR is required before schema design

The contract dictates the shape of every table (`orgunit_id NOT NULL`, RLS on, policies naming the resolver, isolation tests present). Designing the first schema without it means either retrofitting isolation later — expensive and error-prone — or discovering that the resolver's shape is wrong after every table has been written against it.

## References

- ADR-005, ADR-008, ADR-010, ADR-011.
- Validation Report §3 G2, §2 A9, §7 R2.
