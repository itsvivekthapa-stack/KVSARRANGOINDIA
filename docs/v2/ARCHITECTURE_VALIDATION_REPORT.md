---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# Version 2 Architecture Validation Report

Reviews ADR-005 through ADR-010 as a single architectural system. No new features, no schema, no implementation planning. Purpose: certify internal consistency and readiness before database design begins.

---

## 1. Cross-ADR consistency

Each pair of the six v2 ADRs was checked for direct contradictions and hidden coupling.

| Pair | Interaction | Verdict |
|---|---|---|
| 005 ↔ 006 | Side-by-side cutover requires the v2 domain model to exist per-school before migration. Consistent — 006 is a prerequisite of 005 and both acknowledge it. | Consistent |
| 005 ↔ 009 | School-scoped cutover is the mechanism; pilot cohort is the sequencing. 009 constrains 005 to 3–5 schools first. | Consistent, complementary |
| 005 ↔ 010 | Read-only v1 + writable v2 on the same Postgres cluster is compatible with "boring infra." No new services required. | Consistent |
| 006 ↔ 007 | Deterministic core consumes first-class Teacher/Session records. AI ingestion outputs those records for human confirmation. | Consistent |
| 006 ↔ 008 | OrgUnit sits above School; School owns Sessions/Timetables/Teachers. Layering is clean. | Consistent |
| 007 ↔ 009 | Pilot success criteria include ingestion accuracy — precisely the AI-at-edges surface 007 defines. | Consistent, reinforcing |
| 008 ↔ 010 | Deferring tree encoding is compatible with boring infra; both refuse premature commitment. | Consistent |
| 009 ↔ 010 | Small ops surface is what makes a real pilot feasible with the current team. | Consistent |

**No direct contradictions found.** No ADR silently assumes behavior that another ADR forbids.

### Hidden coupling worth naming (not contradictions)

1. **005 depends on 006 being delivered first.** A school cannot be cut over until v2's domain model can represent it. This is an implicit ordering constraint; make it explicit in the implementation plan.
2. **009's "shadow mode" language appears in both 005 and 009.** They agree, but "shadow mode" is not itself defined in an ADR — it is currently a shared informal term (see §3, Gap G1).
3. **008 leaves encoding open, but 010 commits to shared-schema RLS.** Whichever tree encoding is chosen must be expressible in Postgres and compatible with RLS predicates on OrgUnit subtrees. This narrows the encoding choice (e.g. rules out anything requiring an external graph store) — worth acknowledging when the encoding ADR is written.

---

## 2. Undocumented assumptions

Assumptions the ADR set relies on but does not state:

- **A1. Single Postgres cluster hosts both v1 and v2 during the migration window.** Implied by 005 + 010; never stated. If ops ever needed to split them, 005's cutover story would change.
- **A2. "Shadow mode" means v2 reads v1 data, generates arrangements, and compares — but does not publish.** Used in 005 and 009 without a definition.
- **A3. School identity is stable across v1 → v2.** Cutover assumes each school has a single, canonical identity on both sides. Not stated.
- **A4. Teachers do not move between schools mid-session in v2.** The Teacher aggregate in 006 is scoped to School/Session; cross-school transfer is undefined.
- **A5. AcademicSession boundaries are per-school, not global.** 006 implies but does not say this. KVS sessions are national in practice; the ADR should confirm whether Session is a global calendar or a per-school record.
- **A6. AI provider abstraction (007) has no fallback SLO.** "Provider-independent" is stated; behavior when the current provider is down is not.
- **A7. Pilot cohort selection authority is undefined.** 009 defines the size and criteria, not who picks the schools or approves graduation to the next cohort.
- **A8. Read-only v1 retention period is undefined.** 005 says "indefinitely"; no archival, export, or deletion policy is set.
- **A9. RLS is the sole tenant isolation mechanism** (implied by 010). No defense-in-depth layer named.

None of these block the architecture, but each will surface as a decision during implementation. Recommend they be resolved either by amending the relevant ADR or by writing the foundational ADRs listed in §5.

---

## 3. Architectural gaps

Gaps the current six ADRs do not cover and that implementation will hit early:

- **G1. Identity & auth model for v2.** Multi-tenancy changes what "an admin" means. v1 has three roles in a single tenant; v2 needs at minimum: platform operator, OrgUnit governor (at each tree level), school administrator, teacher (future). No ADR addresses this.
- **G2. Tenant isolation guarantee.** 010 names RLS as the mechanism; there is no ADR stating the isolation contract (what must never leak, how it is tested, what an isolation failure means operationally).
- **G3. Data lifecycle.** Retention, export, deletion, and cross-session archival are unaddressed. Relevant for read-only v1 archives (005) and for session rollover (006).
- **G4. Ingestion contract.** 007 names AI-at-ingestion but does not define the boundary: what structured shape must AI output, what does human confirmation look like, what happens on rejection.
- **G5. Session rollover mechanics.** 006 introduces AcademicSession; the mechanics of ending one session and starting the next (rosters, timetables, in-flight arrangements) are unspecified.
- **G6. Observability & auditability at multi-tenant scale.** v1 has `activity_logs`; v2 needs a stated position on per-tenant audit, cross-tenant operator visibility, and PII in logs.
- **G7. Backup, restore, and disaster recovery** for a shared-schema multi-tenant Postgres. Not addressed anywhere.

G1, G2, G4, and G5 are the ones that will block or distort schema design if left open. G3, G6, G7 can be resolved in parallel with early implementation but should not be deferred past the pilot.

---

## 4. v1 decisions that now conflict with v2

Reviewed against ADR-001 through ADR-004 and the v1 documentation set.

- **v1 `app_role` enum (`super_admin`, `admin`, `pending_admin`)** is single-tenant and flat. It does not conflict with v2 (v2 gets its own schema per ADR-005) but it cannot be reused as-is — flagged for the v2 identity ADR (G1).
- **v1 teachers-as-strings** is exactly what ADR-006 corrects; not a conflict, an explicit motivation.
- **v1 hardcoded rules (PGT gate, Saturday CCA pool, Bharti Pandey bias)** live in code. ADR-007 keeps the deterministic core, so the rules survive — but they are currently hardcoded to one school. v2 needs them expressible as per-school configuration. Not an ADR conflict; a KNOWN_LIMITATIONS item already tracked.
- **ADR-003 (draft-then-publish)** and **ADR-004 (weekly caps)** carry cleanly into v2 conceptually. They will need to be re-expressed against v2 aggregates but the decisions remain valid.
- **ADR-001 (Firebase Hosting)** and **ADR-002 (Lovable Cloud)** are reaffirmed by ADR-010. No conflict.

**No v1 ADR is invalidated by v2.** v1's implementation-level shortcuts (single-tenant assumptions, string teacher names) are corrected by v2 by design, not by contradiction.

---

## 5. Irreversible decisions to acknowledge

Decisions in the v2 ADR set that are hard or expensive to reverse after implementation begins. These deserve explicit owner acknowledgment before schema work starts.

- **I1. Side-by-side v2 with school-scoped cutover (ADR-005).** Once schools start cutting over and v1 is frozen read-only per-school, rolling back to a unified v1 is not practical. Freezing is the point of no return per school.
- **I2. Shared-schema multi-tenancy with RLS (ADR-010).** Moving later to database-per-tenant is a large migration. Choosing shared-schema now commits us for the foreseeable v2 lifetime.
- **I3. Domain-first sequencing (ADR-006).** Committing engineering time to aggregates before tenancy delays the first v2 school. Reversing this order later means shipping v2 on top of the wrong aggregates.
- **I4. Deterministic core boundary (ADR-007).** Once teachers, admins, and auditors rely on reproducible engine output, expanding AI into decision authority is a trust reset, not a feature toggle.
- **I5. Pilot-before-national (ADR-009).** Skipping or shortening the pilot to accelerate rollout undoes the primary safety mechanism of v2.

Note: **ADR-008 is deliberately reversible** — the tree encoding is deferred precisely so the choice can be made from evidence. That is the only ADR of the six that is *not* on this list, by design.

---

## 6. Recommended additional foundational ADRs

Recommended, not created. Each is justified as foundational (would be painful to reverse and cross-cuts multiple modules), and each maps to a gap in §3.

1. **ADR-011 — v2 identity, roles, and OrgUnit-scoped permissions.** Resolves G1. Cannot design schema for user/role tables without it.
2. **ADR-012 — Tenant isolation contract and RLS discipline.** Resolves G2. Makes the isolation guarantee testable and reviewable.
3. **ADR-013 — Ingestion contract between AI and the deterministic core.** Resolves G4. Defines the structured shape and the human-confirmation surface that ADR-007 assumes.
4. **ADR-014 — AcademicSession lifecycle and rollover.** Resolves G5. Session semantics are foundational to every aggregate in ADR-006.
5. **ADR-015 — "Shadow mode" definition and cutover verification criteria.** Resolves A2 and tightens ADR-005 + ADR-009. Removes an informal term from the two most safety-critical ADRs.

Optional but recommended before national expansion (not blocking the pilot):

6. **ADR-016 — Data retention, export, and deletion policy** (G3, A8).
7. **ADR-017 — Multi-tenant observability and audit posture** (G6).
8. **ADR-018 — Backup and disaster recovery for shared-schema Postgres** (G7).

ADRs 011–015 are foundational and should be written before database schema design. ADRs 016–018 should be written before the first cohort expansion after pilot.

---

## 7. Remaining architectural risks

- **R1. Domain-first delays the first v2 school.** Real, accepted trade-off from ADR-006. Risk is schedule pressure eroding aggregate quality; mitigation is holding the line.
- **R2. Shared-schema tenancy blast radius.** A bad query or bad RLS policy affects multiple tenants. Mitigated by ADR-012 (once written) and query review discipline.
- **R3. Ingestion accuracy is the pilot's real gate.** If AI ingestion cannot hit the pilot's stated accuracy on real school inputs, the pilot fails regardless of core engine quality.
- **R4. Read-only v1 archive grows unbounded.** Low urgency, real cost eventually; ADR-016 addresses.
- **R5. OrgUnit encoding decision is deferred.** Correct per ADR-008, but until the encoding ADR is written, some governance queries cannot be planned in detail.

None of these risks invalidate the ADR set. Each is a known cost of the chosen architecture.

---

## 8. Verdict

**Architecture Approved with Required Amendments.**

The v2 ADR set (005–010) is internally consistent, has no contradictions, and correctly identifies the foundational commitments for a national multi-tenant KVS ARRANGO. However, it is **not yet complete enough** to enter database schema design without resolving the following before implementation planning begins:

**Blocking before schema design:**
- Write ADR-011 (identity & permissions), ADR-012 (tenant isolation contract), ADR-013 (ingestion contract), ADR-014 (session lifecycle), ADR-015 (shadow-mode definition).
- Owner acknowledgment of the five irreversible decisions in §5 (I1–I5).
- Explicit confirmation of assumptions A1, A3, A5 (single cluster, school identity stability, session scope).

**Non-blocking but scheduled before national expansion:**
- ADR-016, ADR-017, ADR-018.
- Resolution of assumptions A6, A7, A8, A9.

Once ADRs 011–015 are drafted and reviewed under the same claim-by-claim process used for 005–010, and the §5 irreversibles are explicitly acknowledged, v2 is ready to transition into database and system design.
