---
Status: Accepted (with amendments)
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-011 — v2 identity, roles, and OrgUnit-scoped permissions

**Date:** 2026-07
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)
**Status:** Accepted with amendments (identity-provider independence, permission-based extension, temporary assignments, auditable authorization, federation-ready Principals).


## Problem Statement

v1 ships a single-tenant flat role model (`super_admin`, `admin`, `pending_admin` in `user_roles`) that assumes one school and one administrative surface. v2 introduces multi-tenancy (ADR-005) and an OrgUnit tree (ADR-008), which changes what "an administrator" means: a KVS regional officer must see many schools without seeing everything, a school administrator must see only their school, and Lovable operators must be able to act across tenants for support without silently becoming implicit admins everywhere. The v1 enum cannot express any of this. Gap **G1** in the Architecture Validation Report calls this out as blocking schema design: user tables, role tables, and every RLS policy in v2 depend on the identity model being fixed first.

## Decision

Adopt a **six-part** identity model for v2, all scoped to the OrgUnit tree from ADR-008:

1. **Principals are application identities, not authentication identities.** Every actor is a `Principal` with a stable id that is independent of any authentication provider. Authentication (Google, Microsoft, email/password, magic link, future SSO/SAML, service tokens) proves *who the user is*; the Principal represents *who the system knows them as*. Multiple authentication methods may be attached to, replaced on, or detached from a single Principal over time without changing the Principal id or any downstream reference. The Principal model is deliberately generic and does not assume KVS is the only organisation the platform will ever serve — future federation with additional organisations must not require redesigning identity (see ADR-005/010 for tenancy).
2. **Closed role-type set.** A small, closed set of role types: `platform_operator`, `orgunit_governor`, `school_administrator`, `school_contributor` (the v1 "admin" equivalent, scoped to one school), and `pending_school_administrator`. Adding a role type requires a new ADR — the set is deliberately closed. **Roles do not grow; permissions do** (see clause 3).
3. **Permissions are the long-term extension point.** Each role grants a defined set of **permissions** (fine-grained capability strings, e.g. `arrangement.publish`, `teacher.edit`, `roster.import`). New capabilities are added by defining new permissions and attaching them to existing roles — not by inventing new roles. Permission checks resolve `role → permissions` centrally; application code and RLS policies express intent as "does this principal have permission P at this OrgUnit?" wherever possible, falling back to role-type checks only where a whole role is meaningful.
4. **Role assignments are OrgUnit-scoped and time-bounded.** A grant is `(principal, role_type, orgunit_id, effective_from, effective_until, granted_by, reason)`. `effective_until` is nullable (permanent) but supported first-class, so temporary administrators, acting principals, regional support cover, and emergency delegation are native — not schema workarounds. Governance at a region grants effective scope over that node's subtree. School-level roles are granted at the school node. The only cross-tenant role is `platform_operator`, which is explicit and audited.
5. **One resolver, and every decision is explainable.** A single security-definer function answers "does principal P have permission X (or role R) at or above OrgUnit O, at time T?". The resolver must also be able to produce an **authorization decision record** on demand — capturing *who* acted, *under which role assignment*, *at which OrgUnit*, *which permission was checked*, and *why access was granted or denied* (e.g. "granted via `school_administrator` at OrgUnit #142, assignment #883, active window"). Permission-sensitive actions log this record so investigations and future audit tooling can reconstruct any decision.
6. **Roles never live on profile rows.** All authorization reads go through the resolver against the role-assignment table. Denormalising a role onto a profile row is forbidden (v1's mistake we do not repeat).

Pending-approval (`pending_school_administrator`) remains a first-class role type so the v1 request/rejection/cooldown flow carries into v2 unchanged in spirit.


## Alternatives Considered

- **Reuse v1's `app_role` enum unchanged.** Rejected: cannot express OrgUnit scoping; would force every query to re-derive tenancy from joins, which is exactly what caused v1's authorisation bugs.
- **Attribute-based access control (ABAC) with a policy engine.** Rejected as premature: policy-engine tooling adds a moving part ADR-010 explicitly refuses, and the KVS permission surface is small and hierarchical, which RBAC-over-a-tree handles cleanly.
- **Row-level "owner_id" as the only isolation.** Rejected: cannot represent governance (a regional officer is not the "owner" of a school's rows) and cannot represent cross-tenant operator access without a backdoor.
- **Per-tenant database users** (Postgres roles per school). Rejected: incompatible with ADR-010's shared-schema, RLS-based tenancy; operationally heavy at 1,200+ schools.

## Trade-offs

**Good**
- One resolver function, one mental model, one audit surface.
- Governance queries ("everyone with any role in Region X") are a single query over role assignments.
- Adding a new OrgUnit level does not require a schema change to the identity model — only new nodes.

**Bad / neutral**
- Every RLS policy in v2 must call the resolver; a bug in the resolver is a blast-radius bug. Mitigated by ADR-012 (isolation contract) and by keeping the resolver small and heavily tested.
- Closed role-type set means new administrative surfaces require an ADR, not a config change. This is intentional friction.

## Long-term Implications

- Locks in `(principal, role_type, orgunit_id)` as the canonical grant shape. Changing it later is a data migration across every tenant.
- Establishes that OrgUnit is load-bearing for authorisation, not only for reporting — reinforces ADR-008 and constrains the tree encoding decision (the encoding must make "at or above this node" cheap).
- Sets the precedent that role changes are auditable events, not silent flag flips — feeds ADR-017 (observability) when written.

## Migration Impact

- v1 continues to use its flat enum until its school is cut over per ADR-005. No change to v1 tables.
- At cutover, each v1 role is mapped to a v2 role assignment scoped to that school's OrgUnit: `super_admin` → `school_administrator` at the school node, `admin` → `school_contributor` at the school node, `pending_admin` → `pending_school_administrator` at the school node. `platform_operator` is not auto-granted; it is created explicitly for Lovable operators.
- Frozen v1 (per ADR-005) keeps its own role rows; they are never read by v2.

## Why this ADR is required before schema design

Every table in v2 that holds tenant data will have an RLS policy that names the resolver defined here. Without a fixed identity model, we cannot write the `user_roles` equivalent, cannot write any RLS policy, and cannot write the `has_role` resolver — meaning we cannot design a single tenant-bearing table correctly.

## Amendments (2026-07-19, on approval)

1. **Identity-provider independence.** Clause 1 rewritten to state Principals are application identities and remain stable across attach/replace of any authentication provider.
2. **Permission-based extension.** Clause 3 added: roles stay closed; capabilities grow via **permissions**, not new role types.
3. **Temporary assignments.** Clause 4 adds `effective_from` / `effective_until` (plus `granted_by`, `reason`) as first-class fields on every role assignment.
4. **Auditable authorization.** Clause 5 requires the resolver to produce an explainable authorization decision record (who, which role assignment, which OrgUnit, which permission, why) for permission-sensitive actions.
5. **Future federation.** Clause 1 explicitly forbids assuming KVS is the only tenant; the Principal model must accommodate additional organisations without redesign.

## References

- ADR-005 (school-scoped cutover), ADR-008 (OrgUnit tree), ADR-010 (shared-schema RLS).
- Validation Report §3 G1, §2 A9.

