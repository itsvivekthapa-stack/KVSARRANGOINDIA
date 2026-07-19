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

## Decision (proposed)

Adopt a four-part identity model for v2, all scoped to the OrgUnit tree from ADR-008:

1. **Principals.** Every actor is a `Principal` with a stable id, independent of email. Human users are one Principal; future service accounts are another kind. Identity is not a synonym for a Supabase auth user — it is the durable entity the rest of the system references.
2. **Role types.** A small, closed set of role types: `platform_operator`, `orgunit_governor`, `school_administrator`, `school_contributor` (the v1 "admin" equivalent, scoped to one school), and `pending_school_administrator`. Additional role types require a new ADR — the set is deliberately closed.
3. **Role assignments are OrgUnit-scoped.** A role is always granted `(principal, role_type, orgunit_id)`. Governance at a region grants the role at that OrgUnit node; the effective scope is that node's subtree. School-level roles are granted at the school node. There is no such thing as a "global admin" other than `platform_operator`, which is explicitly cross-tenant and logged.
4. **Permission checks read from role assignments, not from booleans on the profile.** A single security-definer function resolves "does this principal hold this role type at or above this OrgUnit?" and every RLS policy and API surface uses it. Roles are never denormalised onto profile rows (v1's mistake we do not repeat).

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

## References

- ADR-005 (school-scoped cutover), ADR-008 (OrgUnit tree), ADR-010 (shared-schema RLS).
- Validation Report §3 G1, §2 A9.
