---
Status: Required — must be executed before production cutover
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-19
Referenced by: ADR-012, ADR-015, M9 verification report
---

# RLS Deployment Verification Checklist

The M9 verification report was produced in an environment whose SQL harness runs with a privileged role capable of bypassing Row-Level Security (`BYPASSRLS` or superuser). That is fine for structural inspection, but it means end-to-end tenant isolation could **not** be empirically demonstrated in that environment.

This checklist must be executed **before production cutover** using a genuine authenticated (non-`BYPASSRLS`) application role — i.e. a Supabase JWT-authenticated client, exactly as a real teacher or administrator would use the app. Every test must be recorded (JWT principal, timestamp, tenant/orgunit ids, expected outcome, observed outcome) and the results attached to the cutover verification record (ADR-015).

## Test Fixture

Provision the following before running the battery:

- Two tenants: **Tenant A**, **Tenant B**.
- Two orgunit trees rooted at **root-A** and **root-B**.
- One nested subtree under root-A: **root-A → grade-9 → section-A**.
- Four principals (Supabase auth users), each with an `identity.identities` row pinned to the appropriate tenant:
  - **U-A-admin** — `tenant_admin` at root-A.
  - **U-A-grade** — `orgunit_admin` at grade-9.
  - **U-A-teacher** — `teacher` at section-A.
  - **U-B-admin** — `tenant_admin` at root-B.
- Seed data in each orgunit: one `academic.session` (active) + one `academic.timetable` + one `ops.arrangement`.

## Battery

Each test is run through an authenticated Supabase client bearing the named principal's JWT. Results must match the "Expected" column exactly.

### 1. Cross-tenant reads

| # | Principal | Query | Expected |
|---|---|---|---|
| 1.1 | U-A-teacher | `SELECT * FROM ops.arrangements` | Returns only Tenant A rows in section-A subtree |
| 1.2 | U-A-admin | `SELECT * FROM ops.arrangements WHERE tenant_id = <B>` | 0 rows |
| 1.3 | U-B-admin | `SELECT * FROM academic.sessions WHERE tenant_id = <A>` | 0 rows |
| 1.4 | U-A-admin | `SELECT * FROM identity.persons WHERE tenant_id = <B>` | 0 rows |
| 1.5 | Anonymous (no JWT) | `SELECT * FROM ops.arrangements` | 0 rows / permission denied |

### 2. Cross-tenant writes

| # | Principal | Attempt | Expected |
|---|---|---|---|
| 2.1 | U-A-admin | INSERT into `ops.arrangements` with `tenant_id=<B>` | RLS denies |
| 2.2 | U-A-admin | UPDATE Tenant B row `SET status='archived'` | 0 rows affected |
| 2.3 | U-A-admin | DELETE Tenant B row | 0 rows affected |
| 2.4 | U-B-admin | INSERT `identity.person_roles` for a Tenant A person | RLS denies |

### 3. Orgunit ancestry scoping

| # | Principal | Query | Expected |
|---|---|---|---|
| 3.1 | U-A-grade | Read arrangements in section-A | Allowed |
| 3.2 | U-A-grade | Read arrangements in a sibling section under grade-10 | Denied (different subtree) |
| 3.3 | U-A-teacher | INSERT into `academic.timetable_slots` in section-A | Denied (teacher = read only) |
| 3.4 | U-A-admin | INSERT into `academic.subjects` at root-A | Allowed |

### 4. Session scoping & archived immutability

| # | Principal | Attempt | Expected |
|---|---|---|---|
| 4.1 | U-A-admin | UPDATE arrangement in an active session | Allowed |
| 4.2 | U-A-admin | UPDATE arrangement in an archived session | Trigger blocks (session archived) |
| 4.3 | U-A-admin | INSERT into `ops.arrangements` referencing an archived session | Trigger blocks |
| 4.4 | U-A-admin | UPDATE `academic.sessions SET state='draft'` on an archived session | Trigger blocks (logical immutability) |

### 5. Role capability enforcement

| # | Principal | Attempt | Expected |
|---|---|---|---|
| 5.1 | U-A-teacher | INSERT into `ops.arrangements` | Denied (teacher lacks `write`) |
| 5.2 | U-A-teacher | DELETE from `ops.arrangements` | Denied (teacher lacks `delete`) |
| 5.3 | U-A-admin | INSERT `ingestion.candidates` without reviewer role | Denied |
| 5.4 | User with `reviewer` role on section-A | INSERT `ingestion.candidates` in section-A | Allowed |
| 5.5 | U-A-teacher | UPDATE own `identity.persons.display_name` | Denied (persons write requires admin) |

### 6. SECURITY DEFINER surface — cannot be abused

| # | Principal | Attempt | Expected |
|---|---|---|---|
| 6.1 | U-A-teacher | `SELECT platform.has_orgunit_access('<some other uid>', <B>, <B-orgunit>, 'read')` | Returns `false` (function reads by `_uid`, not by `auth.uid()`, but only reveals a boolean) |
| 6.2 | U-A-teacher | `SELECT platform.resolve_person('<U-B-admin uid>')` | Returns `NULL` — no rows leaked; Tenant B person id **must not** be returned |
| 6.3 | Anonymous | `SELECT platform.is_platform_operator(auth.uid())` | Permission denied (EXECUTE revoked from `anon`) |
| 6.4 | U-A-teacher | Attempt to grant self `platform_operator` via direct INSERT into `identity.person_roles` | Denied (RLS) |

**Note on 6.2:** If the resolver leaks a Tenant B person id under any circumstance, that is a **Sev-1 isolation failure** — stop cutover.

### 7. Default-deny

| # | Principal | Query | Expected |
|---|---|---|---|
| 7.1 | U-A-admin | `SELECT * FROM audit.events` | Permission denied / 0 rows |
| 7.2 | U-A-admin | `SELECT * FROM metrics.ingestion_accuracy` | Permission denied / 0 rows |
| 7.3 | U-A-admin | INSERT into `audit.events` | Denied |
| 7.4 | U-A-admin | UPDATE `audit.events` | Denied by immutability trigger |
| 7.5 | U-A-admin | `SELECT * FROM audit.breakglass_events` | Denied |

### 8. Break-glass audit trail

| # | Principal | Attempt | Expected |
|---|---|---|---|
| 8.1 | Platform operator | Cross-tenant read via operator RPC | Allowed; `audit.breakglass_events` row appears with operator id, timestamp, target tenant, reason, correlation id |
| 8.2 | Platform operator | Cross-tenant read without providing a reason | Denied by RPC contract |
| 8.3 | U-A-admin (not operator) | Attempt to write to `audit.breakglass_events` | Denied |

## Reporting

- Run the battery with a scripted client (Node/Deno/pytest against the Supabase HTTP API) — not psql — so the auth path matches real traffic.
- Store the full run log and each principal's JWT sub as the cutover verification artifact (ADR-015).
- Any deviation is a cutover-blocker. No exceptions.
- If the environment changes (new region, new instance class, new Supabase version), re-run before continuing.

## Cadence

- Once before production cutover.
- Once after any RLS-touching migration lands in production.
- Quarterly as part of ADR-012 compliance review.
