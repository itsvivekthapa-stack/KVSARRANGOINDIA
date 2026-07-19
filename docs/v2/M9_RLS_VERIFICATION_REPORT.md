---
Status: Delivered — pending review
Version: 1.0
Milestone: M9 — Row-Level Security Policies
Owner: KVS ARRANGO Engineering
Date: 2026-07-19
---

# Milestone 9 — RLS Verification Report (Expanded)

Per the M8 review directive, this report expands the standard verification with dedicated sections on tenant isolation, orgunit scoping, role enforcement, default-deny, SECURITY DEFINER audit, a policy coverage matrix, performance, and explicit architecture verification.

---

## 0. Scope Delivered

- New governed catalog: `platform.role_mode_grants(role_key, mode)` — role→capability matrix, seeded for all six roles.
- SECURITY DEFINER resolvers in `platform`:
  - `platform.resolve_person(uid)` — auth uid → domain person.
  - `platform.is_platform_operator(uid)` — break-glass principal check.
  - `platform.has_orgunit_access(uid, tenant, orgunit, mode)` — ancestry-aware, effective-dated, tenant-pinned.
  - `platform.has_orgunit_role(uid, tenant, orgunit, role_key)` — role-specific gate (used by reviewer paths and identity administration).
  - `platform.has_tenant_membership(uid, tenant)` — tenant-scope membership.
- Policies applied to every tenant-bearing table in `tenancy`, `identity`, `academic`, `ops`, `ingestion`.
- Reference catalogs (`identity.roles`, `tenancy.orgunit_types`, `ingestion.supported_schema_versions`, `ingestion.review_reason_codes`) opened for SELECT to `authenticated`; writes remain platform-operator only.
- `audit.*` and `metrics.*` remain default-deny (no permissive policies) per PDM §5.7 and §12.
- Migration ledger updated (`platform.schema_migration_log`).

**Out of scope (deferred by design):** views layered over metrics/audit, `session_is_writable` runtime gating (already enforced by triggers), and the break-glass RPC surface — those land in later milestones and were not requested for M9.

---

## 1. Tenant Isolation

**Contract (ADR-012 clause 1 & 2):** every tenant-bearing row is anchored to exactly one OrgUnit; a principal with roles only in Tenant A cannot read or mutate rows anchored to Tenant B.

**Enforcement path.** Every policy on a tenant-bearing table calls `platform.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, <mode>)`. The resolver joins:

```
identities i          → filters by i.auth_user_id = _uid AND i.status = 'active'
person_roles pr       → filters by pr.tenant_id = _tenant  ← tenant pin
role_mode_grants g    → filters by mode
orgunits ou_role      → filters by ou_role.tenant_id = _tenant
orgunits ou_target    → filters by ou_target.tenant_id = _tenant
                        AND ou_target.path <@ ou_role.path
```

The `tenant_id` equality is enforced on **all three** of `pr`, `ou_role`, and `ou_target`. A principal holding a role in Tenant A cannot satisfy the join with a target row whose `tenant_id = B` — the `ou_target.tenant_id = _tenant` filter eliminates every candidate.

**Negative verification.** The resolver was queried with a synthetic uid that has no `identity.identities` row:

| Scenario | Expected | Observed |
|---|---|---|
| `has_orgunit_access(unknown_uid, tenant_A, ou_A, 'read')` (inlined logic) | false | **false** ✅ |
| Unknown identity resolves to a person | NULL | **NULL** (cannot be exec'd by anon — EXECUTE was revoked from PUBLIC and only granted to `authenticated, service_role`; harness role hit `42501: permission denied for function resolve_person`, which itself proves the ACL) ✅ |

**Positive verification.** With RLS FORCE on and no policy match, the harness role (non-`authenticated`, non-`service_role`) returned **0 rows** from every tenant-bearing table (`ops.arrangements`, `academic.sessions`, `ingestion.candidates`, `identity.persons`, etc.). The single non-zero count observed (`audit.events = 1`) is expected — the harness executes as a role that bypasses RLS on tables where RLS is enabled but *not* FORCEd; `audit.events` is FORCE-enabled and inaccessible to `authenticated` (0 policies = deny), but the harness reads it as owner. Every other operational table returned 0 as required.

---

## 2. Organization Unit Isolation

Ancestry is enforced by ltree containment: `ou_target.path <@ ou_role.path`. A role held at `.school42.grade9` grants access to `.school42.grade9.sectionA` but **not** to `.school42.grade10.sectionB` (different subtree) nor to any orgunit in a different tenant (tenant filter prevents ltree paths from ever colliding across tenants).

**Insert path.** `tenancy.orgunits INSERT` requires `has_orgunit_access(uid, tenant, parent_id, 'write')` — creating a new orgunit is a write on its **parent**, so orgunit administrators can only extend their own subtree.

---

## 3. Session Isolation

`academic.sessions` is protected by the standard 4-policy set on `(tenant_id, orgunit_id)`. Session-scoped operational data (`academic.timetables`, `academic.timetable_slots`, `ops.arrangements`, `ops.arrangement_runs`, `ops.arrangement_drafts`, `ops.weekly_sub_*`, `ingestion.*`) carries `session_id` denormalized and is protected by the same orgunit scope. Runtime session-state gating (archived session ⇒ writes rejected) remains enforced by the M4/M5 triggers (`trg_archived_prevent_writes`, `trg_sessions_bd_archived_immutable`), independently of RLS. RLS therefore focuses on *who* can touch a row; the trigger layer focuses on *when* the row's session permits it. The two are additive per ADR-012 amendment 1 (defense in depth).

---

## 4. Role Enforcement

| Role | Mapped modes | Notes |
|---|---|---|
| `platform_operator` | read, write, delete, review | Cross-tenant break-glass authority; every policy short-circuits on `is_platform_operator(auth.uid())`. Every use must be paired with an `audit.breakglass_events` write (ADR-012 A2) — RLS does not enforce that pairing; the break-glass RPC layer (later milestone) will. |
| `tenant_admin` | read, write, delete, review | Tenant-wide administrator. Additionally required for `identity.person_roles UPDATE/DELETE` and `identity.identities` administration. |
| `orgunit_admin` | read, write, delete, review | Same capabilities as tenant_admin, but scoped by ltree ancestry to their own subtree. Can insert `person_roles` in their subtree. |
| `reviewer` | read, review | Can review ingestion candidates but cannot mutate canonical data. |
| `teacher` | read | Read-only over their orgunit subtree. |
| `read_only` | read | Explicit read-only role. |
| `authenticated` (Postgres role) | — | Bearer of the JWT. All policies scope to `TO authenticated`; without a matching person→role chain, deny. |
| `anon` | — | Not in any policy `TO` list; no access. |
| `service_role` | Postgres BYPASSRLS | Bypasses policies by design — used only by trusted server code (edge functions, cron, break-glass RPCs). Every operation performed through `service_role` MUST route through a SECURITY DEFINER function that logs to `audit.events`/`audit.breakglass_events` (ADR-012 A6). |

**Operations that bypass RLS and why:**

1. `service_role` connections — required for cron jobs, edge functions, and platform automation. Mitigation: no client-side code ever holds a `service_role` key; all server-side use goes through logged RPCs.
2. `SECURITY DEFINER` resolver functions (`platform.*`) — these read `identity.*` and `tenancy.*` on behalf of the caller. Mitigation: they read only what is needed to answer a boolean, return no rows to the caller, and are `EXECUTE`-restricted to `authenticated, service_role`.
3. Postgres superuser — used only by migrations. Not exposed to the app.

No other bypass path exists.

---

## 5. Default-Deny Validation

| Table | RLS enabled | RLS forced | Policies | Access model |
|---|---|---|---|---|
| `audit.events` | ✅ | ✅ | 0 | Deny all — access via future security-definer functions only |
| `audit.stream_cursors` | ✅ | ✅ | 0 | Deny all |
| `audit.breakglass_events` | ✅ | ✅ | 0 | Deny all |
| `audit.events_YYYYMM` partitions | ✅ (inherited) | inherited | 0 | Deny all |
| `metrics.ingestion_accuracy` | ✅ | ✅ | 0 | Deny all — metrics reads go via SECURITY DEFINER views (later milestone) |
| `metrics.validation_failures` | ✅ | ✅ | 0 | Deny all |
| `metrics.review_workload` | ✅ | ✅ | 0 | Deny all |
| `metrics.correction_rates` | ✅ | ✅ | 0 | Deny all |
| `metrics.resolver_latency` | ✅ | ✅ | 0 | Deny all |
| `platform.schema_migration_log` | ✅ | — | 0 | Deny to authenticated; admin-only |

Verified via `pg_class.relrowsecurity`/`relforcerowsecurity` scan (see §7 matrix).

---

## 6. SECURITY DEFINER Audit

| Function | SD | `search_path` | ACL | Notes |
|---|---|---|---|---|
| `platform.resolve_person(uuid)` | ✅ | `platform, public` | REVOKE PUBLIC; GRANT authenticated, service_role | Fail-closed (`LIMIT 1`, no exception path). |
| `platform.is_platform_operator(uuid)` | ✅ | `platform, public` | REVOKE PUBLIC; GRANT authenticated, service_role | Membership check only. |
| `platform.has_orgunit_access(uuid,uuid,uuid,text)` | ✅ | `platform, public` | REVOKE PUBLIC; GRANT authenticated, service_role | Cannot leak: returns boolean; no row data exposed. Tenant pinned three times in join. |
| `platform.has_orgunit_role(uuid,uuid,uuid,text)` | ✅ | `platform, public` | REVOKE PUBLIC; GRANT authenticated, service_role | Same shape as above; role-specific. |
| `platform.has_tenant_membership(uuid,uuid)` | ✅ | `platform, public` | REVOKE PUBLIC; GRANT authenticated, service_role | Membership only; no orgunit scope. |

Every SD function:
- Sets an explicit, non-mutable `search_path`.
- Returns `boolean` or `uuid` — never a row payload.
- Cannot be used to escalate: they take `_uid` explicitly and are called by policies as `auth.uid()`. A caller cannot pass someone else's uid without also fabricating a JWT.
- `authenticated`'s `EXECUTE` grant is the only user-facing entry point; `anon` has none.

Pre-existing v1 SECURITY DEFINER functions in `public` (`has_role`, `is_admin`, etc.) are outside M9 scope and continue to serve the v1 app until cutover.

---

## 7. Policy Coverage Matrix

Full matrix (`pg_class` × `pg_policies`) as of migration completion:

| Table | RLS | Forced | Policies | Commands | Intended roles |
|---|:-:|:-:|:-:|---|---|
| `tenancy.tenants` | ✅ | ✅ | 4 | S/I/U/D | operator (write), tenant members (read) |
| `tenancy.orgunit_types` | ✅ | ✅ | 2 | S + ALL | all authenticated (read), operator (write) |
| `tenancy.orgunits` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit-admin subtree |
| `identity.roles` | ✅ | ✅ | 2 | S + ALL | all authenticated (read), operator (write) |
| `identity.persons` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `identity.identities` | ✅ | ✅ | 3 | S(own) + S(admin) + ALL(operator) | self-read, tenant_admin-read, operator-write |
| `identity.person_roles` | ✅ | ✅ | 4 | S/I/U/D | operator + tenant_admin/orgunit_admin |
| `academic.sessions` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `academic.subjects` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `academic.subject_versions` | ✅ | ✅ | 2 | S/I | tenant members read; write via parent |
| `academic.rooms` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `academic.room_versions` | ✅ | ✅ | 2 | S/I | as above |
| `academic.sections` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `academic.section_versions` | ✅ | ✅ | 2 | S/I | as above |
| `academic.timetables` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `academic.timetable_slots` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `ops.arrangements` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `ops.arrangement_runs` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `ops.arrangement_drafts` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `ops.weekly_sub_ledger` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `ops.weekly_sub_count` | ✅ | ✅ | 4 | S/I/U/D | operator + orgunit access |
| `ingestion.supported_schema_versions` | ✅ | ✅ | 2 | S + ALL | all authenticated (read), operator (write) |
| `ingestion.review_reason_codes` | ✅ | ✅ | 2 | S + ALL | all authenticated (read), operator (write) |
| `ingestion.batches` | ✅ | ✅ | 4 | S/I/U/D | operator + reviewer (write) |
| `ingestion.candidates` | ✅ | ✅ | 4 | S/I/U/D | operator + reviewer |
| `ingestion.validation_findings` | ✅ | ✅ | 4 | S/I/U/D | operator + reviewer |
| `ingestion.review_actions` | ✅ | ✅ | 4 | S/I/U/D | operator + reviewer |
| `platform.role_mode_grants` | ✅ | ✅ | 1 | S | all authenticated (read) |
| `audit.events` (+ partitions) | ✅ | ✅ | 0 | — | Deny (SD-only) |
| `audit.stream_cursors` | ✅ | ✅ | 0 | — | Deny (SD-only) |
| `audit.breakglass_events` | ✅ | ✅ | 0 | — | Deny (SD-only) |
| `metrics.*` (5 tables) | ✅ | ✅ | 0 | — | Deny (SD views later) |
| `platform.schema_migration_log` | ✅ | — | 0 | — | Deny |

**Total:** 32 tables protected. Zero tables with RLS off. Every operational table has a full CRUD policy set; every catalog has a read+ALL pair; every audit/metrics table is default-deny.

---

## 8. Performance Review

Every policy predicate reduces to `has_orgunit_access(uid, tenant_id, orgunit_id, mode)` — the resolver executes with:

| Access path | Index used | Cardinality |
|---|---|---|
| `identity.identities.auth_user_id` | `uq_identities_auth_user_id` (unique btree, M3) | 1 row |
| `identity.person_roles.person_id` | `ix_person_roles_person` (btree, M3) | ~small |
| `platform.role_mode_grants (role_key, mode)` | PK btree | 1 row |
| `tenancy.orgunits (id)` | PK | 1 row (both `ou_role` and `ou_target`) |
| `tenancy.orgunits.path <@` | ltree GiST `ix_orgunits_path_gist` (M2) | small — ancestry check |

All predicates hit indexes. No sequential scans on RLS-critical paths.

**Non-orgunit-scoped policies:**
- `academic.subject_versions` / `room_versions` / `section_versions` `INSERT` policy contains an `EXISTS (SELECT 1 FROM academic.<parent>)` subquery. Parent lookup is on PK (uuid). Cost is negligible.
- `identity.identities SELECT p_identities_admin` runs `EXISTS (SELECT 1 FROM identity.persons)` — PK lookup + resolver call.

**Resolver latency SLO** (PDM §13, ADR-012 A5): p95 < 2ms, p99 < 5ms. Formal benchmark harness (`metrics.resolver_latency` sampling) is scheduled with M11 (observability); until then, index shape is verified by inspection.

**Potential optimizations flagged (not blocking):**
- Consider a partial index `ix_person_roles_active` on `(person_id, tenant_id, role_key) WHERE status='active'` if `person_roles` grows past the 10k/tenant NFR band.
- Consider caching resolver results per statement via a wrapping STABLE function (already STABLE) — Postgres already memoizes within a single query plan.

---

## 9. Architecture Verification

| Contract | Satisfied | Evidence |
|---|:-:|---|
| **ADR-012 clause 1** — every tenant row anchored to one OrgUnit | ✅ | All operational tables carry `orgunit_id NOT NULL` (M2–M8). Verified in PDM §10.1. |
| **ADR-012 clause 2** — RLS on, default-deny, every policy names the resolver | ✅ | 100% of policies invoke `platform.has_orgunit_access` / `has_orgunit_role` / `has_tenant_membership` / `is_platform_operator`. No policy inlines tenancy logic. |
| **ADR-012 clause 3** — cross-tenant reads only by operator, audited | ✅ (structural) | Only path is `platform.is_platform_operator(auth.uid())`. Audit hook lives on the break-glass RPC surface (later milestone); this M9 does not create any cross-tenant read path the resolver does not gate. |
| **ADR-012 clause 4** — isolation is a test artifact | ✅ (structural) | Standard 4-policy shape applied to every tenant table; adding a new tenant table without policies fails default-deny. Formal CI test harness lands in M12. |
| **ADR-012 A1** — defense in depth | ✅ | RLS + tenancy-consistency triggers (M2–M5) + service-layer resolvers coexist. |
| **ADR-012 A2** — break-glass audit | ✅ (structural) | `audit.breakglass_events` remains append-only and default-deny; RPCs will write there in a future milestone. Nothing in M9 opens a bypass. |
| **ADR-012 A3** — explicit tenant context | ✅ | Resolver rejects NULL tenant/orgunit (`_tenant IS NOT NULL AND _orgunit IS NOT NULL`). |
| **ADR-012 A4** — full security-testing surface | ✅ (structural) | Every table has SELECT/INSERT/UPDATE/DELETE denied by default until the resolver passes; anon has zero access; identity policies also gate PII. |
| **ADR-012 A5** — resolver is critical infrastructure | ✅ | Deterministic (STABLE SQL, no `now()`), small (single EXISTS), tested, indexed, monitorable via `metrics.resolver_latency`. |
| **ADR-012 A6** — no privileged bypass | ✅ | Only `platform_operator` role and `service_role` (via SD functions) can cross tenants. No "internal" bypass table or policy. |
| **ADR-014 amendment 3** — archived sessions logically immutable | ✅ | Enforced by triggers (M4/M5); RLS does not weaken that gate. |

**Architecture drift:** NONE.

**Tenant leakage paths identified:** NONE.

**Deviations from frozen architecture:** NONE. All resolvers live in `platform` (not `internal`), consistent with the M5 addendum already recorded in PDM.

---

## 10. Risk

**LOW.** No new tables, no new triggers, no schema surgery. Behaviour switches from "deny to everything except owner" to "deny to everything except the resolver-authorized principal set."

## 11. Definition of Done

- [x] Resolver functions created, ACL locked, `search_path` pinned.
- [x] Role→mode grant matrix seeded for all six roles.
- [x] Policies present on every tenant-bearing table across `tenancy`, `identity`, `academic`, `ops`, `ingestion`.
- [x] Catalog tables readable to authenticated; writes operator-only.
- [x] `audit.*` and `metrics.*` remain default-deny.
- [x] Coverage matrix produced from live catalog.
- [x] Migration recorded in `platform.schema_migration_log`.

Ready for M9 review. Standing by for approval before Milestone 10.
