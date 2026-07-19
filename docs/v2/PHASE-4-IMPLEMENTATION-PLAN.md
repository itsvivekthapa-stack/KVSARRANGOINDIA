# Version 2 — Phase 4 Implementation Plan

**Status:** v1.0 — Approved gate document for production SQL implementation
**Author role:** Lead Software Engineer
**Predecessors (frozen, authoritative — do not redesign):**
- ADR-005 → ADR-015 (Accepted)
- `ARCHITECTURE-COMPLETION-REPORT.md`
- `DATABASE_DESIGN_LOGICAL.md` v1.0 (Frozen)
- `DATABASE_DESIGN_PHYSICAL.md` v1.0 (Frozen)

**Operating rule for Phase 4:** if a question is answered by an approved ADR or the frozen logical/physical design, we build it. We only stop to redesign on a genuine contradiction, missing requirement, or blocker discovered in implementation.

---

## 1. Implementation Roadmap

Phase 4 delivers Version 2 in **14 milestones**, grouped into four bands. Each milestone produces one or more numbered migrations, a paired verification migration, and tests. No milestone is "done" until its verification migration passes in CI and the DoD (§10) is satisfied.

| Band | Milestones | Purpose |
|---|---|---|
| **A — Substrate** | M1 | Extensions, schemas, enums, shared utilities. The floor. |
| **B — Domain schema** | M2 → M8 | Bounded contexts in dependency order: Tenancy → Identity → Academic → Operations → Ingestion → Audit → Metrics. |
| **C — Behaviour & security** | M9 → M11 | RLS, triggers/functions, views. Behaviour lights up. |
| **D — Data & verification** | M12 → M14 | Seed data, verification migrations, automated database tests. |

Total scope: ~40–60 migration files. Target throughput: 2–4 milestones per week once M1–M2 land.

---

## 2. Migration Sequence

Migrations are strictly ordered `NNN_slug.sql` under `supabase/migrations/`, following the physical design §15 file layout and §32 SQL standards. Sequence within each milestone:

1. Domain migration(s) — `CREATE TABLE`, columns, constraints, indexes.
2. Grant migration — explicit `GRANT` to `authenticated` / `service_role` (and `anon` only where a policy allows).
3. RLS enable + policies migration (or deferred to M9 if the milestone precedes the security model landing).
4. Trigger/function migration for that milestone's invariants.
5. **Verification migration** — asserts row counts, constraints, indexes, RLS status, resolver latency where relevant. Fails the deploy on regression.

Migrations are never renumbered or edited after merge. Fixes are new migrations (physical §29 — schema evolution policy).

---

## 3. Dependency Graph

```
M1  Substrate (extensions, schemas, enums, utils)
 │
 ├─► M2  Tenancy (orgunit tree, orgunit_types, tenants)
 │        │
 │        ├─► M3  Identity (principals, roles, role_assignments, grants)
 │        │        │
 │        │        └─► M9  RLS (depends on resolver from M3)
 │        │
 │        ├─► M4  Academic (session, section, subject, room, teacher)
 │        │        │
 │        │        ├─► M5  Operations (timetable, arrangement, ledger)
 │        │        │
 │        │        └─► M6  Ingestion (candidates, batches, validation)
 │        │
 │        ├─► M7  Audit (audit.event, break_glass, correlation)
 │        │
 │        └─► M8  Metrics (append-only quality/perf metrics)
 │
 ├─► M10 Triggers & Functions (invariants, lifecycle, rollover)
 │        depends on: M2–M8 tables existing
 │
 ├─► M11 Views (admin read models, reporting projections)
 │
 ├─► M12 Seed data (catalogs: role, orgunit_type, reason_code, rule_applied_code)
 │
 ├─► M13 Verification migrations (aggregate checks across all schemas)
 │
 └─► M14 Automated database tests (pgTAP-style + application tests)
```

**Hard edges:** M9 (RLS) requires the resolver from M3. M10 requires all target tables from M2–M8. M13/M14 require everything before them. Nothing in M2–M8 may reference identity or tenancy machinery that has not landed yet.

---

## 4. Estimated Implementation Order

Ordered list, one line per unit of work. Numbers are indicative sizing, not commitments.

| # | Unit | Size | Notes |
|---|---|---|---|
| 1 | M1 Substrate | S | Extensions with fallbacks (physical §28); `platform`, `tenancy`, `identity`, `academic`, `ops`, `ingestion`, `audit`, `metrics`, `migration_v1` schemas; shared enums; `set_updated_at`, `assert_tenant_consistency` utils. |
| 2 | M2 Tenancy | M | `tenants`, `orgunit_types`, `orgunits` (ltree path + array fallback), `feature_flags`, `schema_migration_log`. |
| 3 | M3 Identity | L | `principals`, `roles`, `role_assignments`, `governance_grants`, `has_role_at`, **resolver** (ADR-011), tests. |
| 4 | M4 Academic | M | `academic_session` + state machine skeleton, `section`, `subject`, `room`, `teacher`, `_versions` tables per LDM §22. |
| 5 | M5 Operations | L | `timetable`, `timetable_cell`, `arrangement`, `arrangement_run`, `arrangement_draft`, weekly ledger, publication invariants. |
| 6 | M6 Ingestion | M | `ingestion_batch`, `ingestion_candidate` (versioned interchange model), `validation_result`. |
| 7 | M7 Audit | S | `audit.event` (append-only, stream_key + sequence), `break_glass_event`, correlation. |
| 8 | M8 Metrics | S | Append-only metrics tables per LDM §26. |
| 9 | M9 RLS | L | Enable + policies on every tenant-bearing table; all policies name the resolver (ADR-012). |
| 10 | M10 Triggers & Functions | L | Tenancy/session consistency triggers; session rollover + rollback (ADR-014); publication uniqueness; archival immutability. |
| 11 | M11 Views | M | Admin read models, cutover verification record projection (ADR-015). |
| 12 | M12 Seed data | S | Role catalog, orgunit_type catalog, reason codes, rule-applied codes with lifecycle. |
| 13 | M13 Verification migrations | M | Cross-schema assertions; grants coverage; RLS coverage; index coverage. |
| 14 | M14 Automated database tests | L | Isolation battery (ADR-012 A4), resolver perf, contract tests, shadow-mode tests (ADR-015). |

Rough total: ~4–6 weeks of focused implementation, gated by verification passing at each step.

---

## 5. Parallelizable Work

Once **M1 and M2 have landed**, the following streams can proceed in parallel:

- **Stream α (Domain):** M4 → M5 → M6
- **Stream β (Security):** M3 → M9 (resolver + RLS)
- **Stream γ (Observability):** M7 + M8

Merge point: **M10** requires all three streams. **M11–M14** are sequential after M10.

Non-parallelizable: M1, M2, M10, M13, M14. These are serialisation points on purpose — they change the floor everyone else stands on.

---

## 6. High-Risk Migrations

Flagged for extra review, staged rollout, and mandatory game-day rehearsal on a scratch project before production.

| Milestone | Risk | Why | Mitigation |
|---|---|---|---|
| M1 | Extension install | `ltree` / `pgcrypto` may be restricted on hosting | Fallback plans per physical §28; run in a scratch project first. |
| M3 | Resolver correctness | Every RLS policy will call it (ADR-012 A5) | Positive/negative/boundary tests before M9 lands; p95 budget asserted in CI. |
| M5 | Operations invariants | Publication uniqueness + weekly caps + session pinning interact | Trigger tests + concurrency tests under `SERIALIZABLE`. |
| M9 | RLS enable | A wrong policy blocks all reads or leaks cross-tenant | Enable per-table, with the isolation battery running against each before the next is enabled. |
| M10 | Session rollover | Multi-table state transition (ADR-014) with rollback window | Runs inside single transaction; rollback function tested first; game-day rehearsal on a cloned school. |
| M13/M14 | Broad assertions | A single false positive blocks all deploys | Verification migrations are themselves reviewed as production code. |

---

## 7. Verification After Each Milestone

Every milestone ends with:

1. **Verification migration** passes locally and in CI (structural asserts).
2. **Targeted tests** for that milestone pass (unit + integration where relevant).
3. **Isolation battery** (once M9 has landed) passes against every tenant-bearing table introduced or touched.
4. **Resolver p95** ≤ 3 ms (physical §30) once the resolver exists.
5. **Grants coverage report:** every new public-schema table has explicit grants.
6. **Traceability delta:** every new construct is mapped in the physical design's traceability matrix, or the matrix is updated in the same PR.

A milestone that cannot satisfy all six is not merged — the fix is a new migration, not a retroactive edit.

---

## 8. Rollback Checkpoints

Rollback is defined at the **milestone boundary**, not the migration boundary. Between milestones the schema is in a known-good, verified state.

- **Forward rollback (preferred):** ship a new migration that reverses the offending change. Never edit a merged migration.
- **PITR restore:** available for catastrophic issues. Anchor points bracket every milestone thanks to physical §31 (re-armed backup after each schema change).
- **Feature flag disable:** for schema landed but behaviour not activated (physical §29 #5). This is the cheapest rollback and should be the default posture for user-visible changes.
- **Per-school rollback (ADR-005):** during shadow mode, a botched cutover restores by re-pointing the school to its frozen v1 archive. Documented separately in the cutover verification record.

Rollback drill: at least once during Phase 4, deliberately roll back the most recent milestone on a scratch project and confirm the verification battery still passes at the previous state.

---

## 9. CI/CD Integration

The pipeline gates every migration PR on the following, in order — fail-closed at each step:

1. **Lint** — `sqlfluff` + in-repo checker for naming, `SECURITY DEFINER` rules, explicit `search_path`, mandatory grants (physical §32).
2. **Migration apply** — fresh scratch database, migrations applied in order. No manual steps.
3. **Verification migrations** — every `NNN_verify_*.sql` runs; any failure fails the build.
4. **Isolation battery** — full ADR-012 A4 test set (unauthorized read/write/update/delete, cross-tenant FK, escalation, anonymous, resolver-failure-closed) against every tenant-bearing table.
5. **Resolver perf** — p50/p95 asserted against budget.
6. **Contract tests** — ingestion contract (ADR-013), session lifecycle (ADR-014), cutover verification (ADR-015).
7. **Type generation** — Lovable Cloud types regenerated after apply; app build must still pass.

Production deploy is a separate promotion step, gated on: green pipeline + confirmed recent base backup + non-empty `schema_migration_log` capture (physical §31).

Non-transactional migrations (`CREATE INDEX CONCURRENTLY`, extension install) carry a header comment declaring their idempotency and recovery steps, and are applied outside the transaction wrapper the pipeline uses by default.

---

## 10. Definition of Done — per milestone

A milestone is **Done** when **every** item below is true. No partial credit.

- [ ] All migration files for the milestone are merged, ordered, and never retroactively edited.
- [ ] Verification migration for the milestone passes in CI.
- [ ] Every new public-schema table has explicit grants in the same migration that created it.
- [ ] Every new tenant-bearing table has `orgunit_id NOT NULL`, RLS enabled default-deny, and policies naming the ADR-011 resolver (once M9 has landed).
- [ ] Every new `SECURITY DEFINER` function sets `search_path` explicitly and revokes `EXECUTE` from `PUBLIC`.
- [ ] Every new column, table, and function carries a `COMMENT ON ...`.
- [ ] Isolation battery is extended to cover the new tables and passes (once M9 has landed).
- [ ] Resolver p95 remains ≤ 3 ms on the CI dataset.
- [ ] Traceability matrix in the physical design is updated for every new construct.
- [ ] Backup schedule re-armed; migration recorded in `platform.schema_migration_log`.
- [ ] Docs updated: `CHANGELOG.md` entry + any affected doc under `docs/v2/`.
- [ ] Owner sign-off recorded on the PR.

**Overall Phase 4 is Done** when M1–M14 are each Done, the full test suite is green, a rollback drill has been rehearsed, and the Implementation Readiness Checklist in the physical design §33 is re-affirmed against the built system.

---

## Appendix A — What Phase 4 explicitly does NOT do

- No new ADRs unless implementation reveals a genuine architectural contradiction.
- No changes to the logical or physical design documents except:
  - Traceability matrix updates.
  - Clarifying comments that do not change behaviour.
  - Amendment blocks explicitly reviewed and approved by the owner.
- No feature work beyond what the frozen designs prescribe.
- No premature optimisation. Indexes and partitions ship as designed; changes are evidence-driven from CI perf reports.

---

**End of Phase 4 Implementation Plan v1.0 — cleared to begin Milestone 1 (Substrate) on approval.**
