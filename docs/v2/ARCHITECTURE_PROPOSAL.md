---
Status: Draft — for owner review
Version: 0.1
Last Updated: 2026-07-19
Owner: KVS ARRANGO Architecture
Phase: V2 — National Platform Architecture
---

# KVS ARRANGO — VERSION 2 ARCHITECTURE PROPOSAL

> A first-principles design for a platform that can serve every Kendriya Vidyalaya in India — not an incremental evolution of v1. This document is a **proposal**, not a plan of record. No production code is written in this phase. Every recommendation here is meant to be argued with before it becomes an ADR.
>
> Written in the voice of the Chief Architect. Where the owner's stated preference is technically weaker than an alternative, that is called out plainly with justification, per the phase brief.

---

## 0. TL;DR (read this first)

1. **Do not migrate v1 in place.** Build v2 as a new schema in the same Lovable Cloud project, run v1 and v2 side-by-side for the pilot school, and cut over per-school. In-place multi-tenancy retrofits on a live production database are the single largest source of scale-out failures I have seen. (§8)
2. **The single most important design decision is not multi-tenancy — it is the internal domain model.** Get `School → AcademicSession → Timetable(version) → TimetableEntry` and `Teacher → Designation → Subject` right, and multi-tenancy becomes a boring RLS problem. Get it wrong, and no amount of tenancy work will save it. (§3, §4)
3. **AI belongs at the edges (ingestion, validation, review), not in the core loop.** The arrangement engine must remain deterministic and testable. This is a stronger position than "AI everywhere" and I will defend it. (§7)
4. **The governance hierarchy the owner proposed (National → Region → School → Primary Admin → Sub-admin → Teacher) is correct in shape but has one flaw**: "Region" as a single tier is insufficient for KVS's actual structure (Zone → Region → Cluster in the real KVS org chart). Recommend a **flexible `org_unit` tree** rather than a fixed 5-level enum. (§6)
5. **Recommended pilot scope for v2.0:** 3–5 schools, one region, one academic session. Do not attempt nationwide launch on v2.0. Nationwide is v2.2+ once the ingestion pipeline is battle-tested on real timetables from schools other than KV No. 2 Delhi Cantt. Shift II. (§11)
6. **Do not build a queue system, a microservice split, a Kubernetes cluster, or a custom auth stack for v2.** Lovable Cloud + Postgres RLS + edge functions covers ~1,200 schools comfortably. Premature infra is the second-largest cause of these projects failing. (§9)

The rest of this document defends each of those claims.

---

## 1. What v1 got right (preserve at all costs)

Before proposing what to change, name what must not regress.

- **Deterministic arrangement engine with named rules.** Saturday CCA pool, XI C Vijay/Anjali fallback, Harpreet XII A, PGT gate, Bharti Pandey accessibility. These are testable, auditable, and correct. v2's engine must be at least this legible.
- **RLS-first security posture.** Every table locked by default. Every policy explicit. v2 keeps this.
- **AI is advisory, humans decide.** `arrango-ai-assist` comments; it does not block publish. v2 keeps this everywhere.
- **Documentation discipline.** The knowledge base standard set in Phase 1–5 (YAML metadata, findings with stable IDs, ADRs for every non-trivial decision) is now the bar. v2 does not lower it.
- **Design system rigor.** Mint/sage identity, semantic tokens, no ad-hoc colors. v2 inherits `index.css` and `DESIGN_SYSTEM.md` unchanged for the school-facing surface.
- **UX polish beyond spec.** The video player, badge notifications, PWA install, PM SHRI → KVS → ARRANGO triad. These are competitive moats. Do not simplify them away in the name of "platform-ification".
- **Firebase Hosting + Lovable Cloud stack.** Cheap, boring, fast. No reason to change (ADR-001, ADR-002 both still hold).

**Rule for v2 design reviews:** if a proposal weakens any item above without a written justification, reject it.

---

## 2. What v1 cannot do (the honest v1 → v2 gap)

Grounded in `KNOWN_LIMITATIONS.md` and `TECH_DEBT_REGISTER.md`, deduplicated and re-ordered by v2-blocking severity:

**Blockers for a second school (structural):**
- No `schools` table; no `school_id` anywhere.
- PGT/TGT rank inferred from teacher name string match (`generator.ts` PGT_NAMES).
- Rooms hardcoded in TypeScript (`ROOMS` constant, `G13` exclusion literal).
- Timetable parser template-locked to KV No. 2 Delhi Cantt. Shift II layout.
- No academic session model; a mid-year timetable change overwrites history.
- Governance is flat: one Primary Administrator per project.

**Blockers for operating at scale (operational):**
- No audit log for administrative overrides.
- No runtime error telemetry (Sentry gap).
- No E2E test coverage.
- No runbooks (incident, rollback, on-call).
- No i18n (Hindi/regional languages).

**Not blockers, do not confuse with above:**
- Draft workflow, notifications, PWA, video player, weekly caps. All work as designed. Carry over unchanged.

The v2 scope must fully close the first list. It should close the second list in parallel. It should **not** touch the third.

---

## 3. Domain model (the most important section)

If we get this right, everything else — tenancy, RLS, AI, migration — becomes routine. If we get it wrong, no amount of platform engineering fixes it.

### 3.1 Core aggregates

```text
Organization (KVS national root)
└── OrgUnit (tree: Zone → Region → Cluster → School, or flatter)
    └── School
        ├── AcademicSession (2026-27, 2027-28, …)
        │   ├── Timetable (versioned; one active per session per shift)
        │   │   └── TimetableEntry (class × day × period → teacher + subject + room)
        │   └── Arrangement (per date; snapshots teacher availability at time of publish)
        │       ├── ArrangementEntry (class × period → substitute teacher)
        │       └── ArrangementDraft (owner override workflow, unchanged from v1)
        ├── Teacher (first-class, not inferred)
        │   ├── Designation (PGT | TGT | PRT | Vice Principal | Principal | Librarian | …)
        │   ├── SubjectQualification (many-to-many with Subject)
        │   ├── AccessibilityConstraint (Bharti Pandey ground-floor rule generalizes here)
        │   └── LeaveRecord
        ├── Room (first-class; typed: classroom | lab | hall; floor; accessibility flags)
        ├── Subject (school-scoped; canonical name + local aliases)
        └── Shift (Shift I / Shift II; a school may run both)
```

### 3.2 Why `OrgUnit` is a tree, not a fixed 5-level enum

The owner proposed National → Region → School → Primary Admin → Sub-admin → Teacher. This mixes two concerns:

- **Organizational structure** (National, Region, School) — real-world hierarchy, varies by KVS org chart.
- **Roles within a school** (Primary Admin, Sub-admin, Teacher) — user permissions.

Model them separately:
- `org_unit` is a self-referencing tree (`id`, `parent_id`, `type`, `name`). Ships with types `national`, `zone`, `region`, `cluster`, `school`. New types can be added by migration without a schema change.
- `role` is per-user, per-school (or per-org-unit for admin roles above school).

This handles the real KVS org chart (which has zones and regions and clusters, not just "region") and future reorganizations without a migration.

**Trade-off:** Trees are harder to query than fixed hierarchies. Mitigation: store `path` (materialized ltree or text like `/national/zone-north/region-delhi/kv-no-2/`) so RLS policies stay one indexed comparison.

### 3.3 The `Teacher` promotion (owner's proposal is correct; strengthen it)

Owner wants teachers as a first-class module. Agreed, and go further:

- **`teachers.designation`** is a foreign key to a `designations` reference table, not a free-text string. Enum-in-DB is tempting but every new KVS role becomes a migration; reference table wins.
- **`teacher_subjects`** is many-to-many. A teacher can qualify to substitute for Physics AND Math without being a "Physics teacher".
- **`teacher_accessibility_constraints`** generalizes the Bharti Pandey rule. Schema: `teacher_id`, `constraint_type` (`ground_floor_only`, `no_stairs`, `avoid_rooms`, `preferred_rooms`, `max_periods_per_day`), `params jsonb`, `notes`. The engine reads this table, not a hardcoded name.
- **`teacher_availability`** stores standing availability (M-Sat working days, off-days). `leaves` stores date-range exceptions. The engine unions them.
- **Weekly workload** stays as `weekly_sub_ledger` (v1 design is fine), scoped by `school_id`.

**Why this matters:** it turns every "special case" in v1 (Bharti Pandey rule, Harpreet XII A, Vijay/Anjali pair) from **code** into **data**. That is the single biggest v2 correctness win.

### 3.4 Timetable versioning

- `timetables` has `(school_id, session_id, shift_id, version)` unique. Only one row per `(school_id, session_id, shift_id)` has `is_active = true`.
- Publishing a new timetable version does **not** delete the old one. It flips `is_active`.
- Arrangements FK to the **timetable version** that was active on the arrangement date. Historical arrangements reconstruct correctly forever.
- Rollover to a new academic session: create new session, import/copy timetable, mark active. Old session stays queryable.

This is the direct fix for v1's "single timetable per project" limit.

### 3.5 What is NOT in the v2 domain model

Deliberate exclusions, recorded so they don't leak in:

- **Students.** Not a KVS ARRANGO concern. Never was.
- **Parents.** v3 conversation at earliest.
- **Attendance.** Different product. Do not build a mini-ERP.
- **Grading, exams, results.** Same as above.
- **Payroll, HR.** Same.

If it's not needed to answer "who covers period 5 of XI B on Tuesday", it does not belong in v2.

---

## 4. Multi-tenancy design

### 4.1 The three real options

| Option | Description | When it wins |
|---|---|---|
| **A. Shared schema + `school_id` + RLS** | One database, every table has `school_id`, RLS filters by user's schools. | Default. Best cost, easiest cross-school reporting, worst blast radius per bug. |
| **B. Schema-per-tenant** | Postgres schema per school, same tables. | Regulated tenants, hard isolation needs. Bad at 1,200+ tenants (connection/DDL overhead). |
| **C. Database-per-tenant** | Separate Lovable Cloud project per school. | Enterprise with strict data residency. Ops cost explodes past ~10. |

**Recommendation: Option A.** KVS is one organization, not 1,200 mutually distrustful tenants. Data isolation is a policy problem, not a physical one. The cost delta (A vs C) is roughly 100×. B is a trap at this tenant count.

### 4.2 RLS pattern

Every domain table gets `school_id uuid not null references schools(id)`. Every policy scopes through a security-definer helper:

```sql
-- pseudo, illustrative only, not to be run in this phase
create function public.user_schools(_uid uuid) returns setof uuid
  language sql stable security definer set search_path = public
as $$ select school_id from public.school_memberships where user_id = _uid $$;

create policy "school_scoped_read" on public.teachers
  for select to authenticated
  using (school_id in (select public.user_schools(auth.uid())));
```

Above-school admins (region, national) get their schools by tree traversal in the same helper. RLS complexity stays constant — the helper hides it.

### 4.3 School lifecycle

States: `pending → provisioning → active → suspended → archived`. Each transition is a function call, not a manual UPDATE. Archival keeps data queryable but blocks new arrangements.

### 4.4 School onboarding flow (end-to-end)

1. National/regional admin creates the school (name, org-unit placement, shift(s)).
2. System provisions: default subjects, default period structure, default room slots (blank).
3. National/regional admin invites the school's Primary Administrator by email.
4. Primary Administrator completes: rooms, teachers (import CSV or manual), then uploads timetable(s).
5. Timetable ingestion pipeline (§5) processes upload → produces draft → Primary Administrator confirms.
6. School is `active`. Teachers can be invited.

Every step is resumable. Nothing forces completion in one session. This is the difference between an onboarding flow that works and one that doesn't.

### 4.5 The one thing that scares me about Option A

**A bug in an RLS policy leaks data across schools.** This is the single highest-severity failure mode.

Mitigations (non-negotiable for v2):
- RLS test harness: every policy has a test that asserts "user from school X cannot see school Y's row".
- CI blocks merge if any table in `public` lacks an RLS policy.
- Quarterly review of every policy against the current schema.
- Never grant `service_role` to anything the frontend can call directly.

If we can't commit to that discipline, we should reconsider Option C for the KVS national deployment. I believe we can commit to it.

---

## 5. Intelligent timetable understanding

The current parser understands one school's PDF. Nationwide requires understanding *any* KV's timetable, in any of PDF / Excel / photo / scanned form, with any layout, any abbreviations, any period structure.

This is the hardest technical problem in v2.

### 5.1 Pipeline

```text
Upload → Extract → Interpret → Normalize → Validate → Confirm → Import
   |        |          |           |           |          |         |
  file    text +     structured   canonical  ruleset   human    committed
          layout    proposal      schema     checks    review   timetable
```

Every stage is a discrete step, resumable, inspectable. **No black-box "AI parses PDF, database gets timetable".**

### 5.2 Stage details

- **Extract** — deterministic. PDF → text + layout (pdf.js / pdfplumber). Excel → cells. Image/scan → OCR (Tesseract or provider). No AI decision here; just get bytes into structured tokens.
- **Interpret** — AI. LLM receives extracted tokens + a strict schema definition and returns a proposed timetable in the canonical format. Prompt includes examples of known KV layouts. Returns per-cell confidence.
- **Normalize** — deterministic. Map abbreviations to canonical subjects using a school-scoped `subject_aliases` table (grows over time). Map teacher initials to `teachers.id` via fuzzy match against the school's teacher list.
- **Validate** — deterministic ruleset. Catches: same teacher in two rooms same period, teacher assigned outside working days, unknown subject, unknown room, class with gaps, period count mismatch.
- **Confirm** — human. Primary Administrator sees the proposed timetable with confidence highlights (green ≥95%, yellow 70–95%, red <70%). Can edit any cell inline. **Nothing imports without explicit confirmation.**
- **Import** — deterministic. Writes to `timetables` + `timetable_entries`. Records `ingestion_run_id` for full traceability.

### 5.3 AI provider abstraction

Owner asked for provider-independence. Correct instinct. Design:

- Internal interface: `TimetableInterpreter.interpret(extractedDoc, schoolContext) → InterpretedTimetable`.
- Concrete implementations: `LovableAIInterpreter`, `OpenAIInterpreter`, `GeminiInterpreter`, `AnthropicInterpreter`.
- Selection by config, not by import. Provider swap is a config change.
- All providers return the same schema; comparison and A/B is trivial.

Default provider: **Lovable AI Gateway** (already in stack, no new secret). Fallback: OpenAI (broadest layout coverage in practice).

### 5.4 What I would refuse to build here

- A fully-automatic "no-human-confirm" import mode. Even at 99% confidence, one wrong teacher assignment ripples through weeks of arrangements. Confirmation is cheap; a wrong timetable is not.
- A visual timetable editor from scratch. The confirmation UI is a table with editable cells. Not Google Sheets.

### 5.5 Cost reality check

An interpretation call on a full KV timetable ≈ 40–80k input tokens, ≈ 5k output tokens. At Lovable AI Gateway pricing this is single-digit rupees per timetable. Nationwide (~1,200 schools) × 2 timetables/year = ~2,400 calls/year. **AI cost is not the bottleneck. Confidence and correctness are.**

---

## 6. Governance and roles

### 6.1 Recommended role model

Roles are `(user_id, org_unit_id, role_type)`. A user can hold multiple roles across multiple org units.

- `national_admin` — org_unit_id = national root. Full read across; write scoped to admin functions.
- `region_admin` — org_unit_id = a region node. Read across descendant schools; can invite school primary admins.
- `school_primary_admin` — org_unit_id = a school. Full v1 Primary Administrator powers within that school.
- `school_sub_admin` — org_unit_id = a school. v1 sub-admin powers.
- `teacher` — org_unit_id = a school. Upload, view own assignments.
- `pending` — awaiting approval (v1 access-status flow, unchanged).

### 6.2 Where the owner's proposal needs pushback

- **Do not create a "super_admin" that means "everything everywhere".** It becomes the account that gets phished. Even the national admin should have scoped powers, and destructive operations (delete school, delete teacher) should require a second admin's approval.
- **Do not conflate "role" and "designation".** A Principal is a `designation` (school-org role, affects timetable duties). A `national_admin` is a `role` (system permission). Same person may have one, both, or neither.

### 6.3 What v1's roles become

- v1 `super_admin` → v2 `school_primary_admin` (scoped to their school).
- v1 `admin` → v2 `school_sub_admin`.
- v1 `pending_admin` → v2 `pending` (state on membership, not a role).

Clean migration; no user gets more power than they had.

---

## 7. AI strategy

Owner asked where AI helps and where it doesn't. My position:

### 7.1 Use AI

- **Timetable interpretation** (§5). Nowhere else scales.
- **Arrangement review** (v1's `arrango-ai-assist`, kept). Advisory. Correctness safety net.
- **Fuzzy teacher-name matching during ingestion.** LLM-assisted alias resolution when deterministic fuzzy fails.
- **Onboarding assistance.** A conversational helper for Primary Administrators during first-time setup. Zero decision authority.

### 7.2 Do NOT use AI

- **The arrangement generator itself.** Must remain deterministic. Reasons: reproducibility, testability, explainability to teachers ("why was I assigned?"), speed, cost, and — most importantly — the ability to write ADRs for every rule. An LLM cannot be an ADR.
- **RLS decisions.** Ever.
- **Substitute selection scoring.** Same reasons as generator.
- **Any workflow that must produce identical output for identical input.**

### 7.3 Confidence thresholds (proposed defaults, tune with data)

- ≥95% — pre-fill and highlight green; human still confirms the timetable as a whole, not per-cell.
- 70–95% — pre-fill but require per-cell acknowledgment.
- <70% — leave blank; human must fill.

### 7.4 Cost & maintainability

- All AI calls go through one internal gateway module (`lib/ai/gateway.ts`). Provider swap = config.
- All AI calls log prompt hash, model, tokens, cost, latency. Observability first, optimization later.
- Model choice per workflow, not global. Ingestion may warrant a stronger model; review can use a cheaper one.

---

## 8. Migration from v1 to v2

The most technically dangerous section. Get this wrong and we lose the pilot school's trust.

### 8.1 Approach: side-by-side, per-school cutover — NOT in-place

Why not in-place:
- v1's schema has embedded assumptions (implicit single-school) that would require altering every table's constraints while data is live.
- Any migration bug is production data corruption at a school that depends on this daily.
- Rollback from a partial in-place migration is nightmarish.

Recommended path:

1. **Build v2 schema in the same Lovable Cloud project**, in a separate schema (`v2` or per-app namespace) or as new tables in `public` with a `v2_` prefix. No changes to v1 tables.
2. **Backfill KV No. 2 Delhi Cantt. into v2.** One-time script: create the school, org units, teachers (promote from `PGT_NAMES` + timetable), rooms (from `ROOMS` constant), current timetable, current session.
3. **Run v2 in shadow mode** for 2–4 weeks: v1 remains the source of truth; v2 generates arrangements in parallel and stores them; diffs are logged.
4. **Green-light cutover** only when shadow-mode diff rate is near zero on real workload.
5. **Cut the pilot school over.** v1 goes read-only for that school. New arrangements written to v2 only.
6. **Onboard the next 2–3 schools directly to v2.** They never touch v1.
7. **Decommission v1** only after ~90 days of pilot school stability on v2.

### 8.2 Data mapping

| v1 | v2 |
|---|---|
| implicit school | `schools` row (KV No. 2 Delhi Cantt.) |
| `PGT_NAMES` list | `teachers.designation` = PGT |
| `ROOMS` constant | `rooms` rows, floor derived from name prefix |
| `Bharti Pandey` special case | `teacher_accessibility_constraints` row |
| `timetable_versions` (current) | `timetables` + `timetable_entries`, one active version |
| `arrangements` | `arrangements` + `arrangement_entries`, FK to v2 timetable version |
| `weekly_sub_ledger` | `weekly_sub_ledger` scoped by `school_id` |
| `user_roles.super_admin` | `role_assignments (role='school_primary_admin', org_unit=school)` |

### 8.3 Cutover risks

- **Timetable interpretation for schools 2+ fails.** Mitigation: ingestion pipeline has fallback to fully-manual entry. No school is blocked by AI.
- **RLS bug leaks cross-school.** Mitigation: automated cross-tenant test suite in CI (§4.5).
- **Owner-approved arrangement rules regress.** Mitigation: v1's `generator.test.ts` corpus is portable; port to v2 generator and require green before cutover.

---

## 9. Scalability and operations

Nationwide (~1,200 schools, ~50 teachers/school, ~60,000 teachers total) is well within Postgres reach. Don't over-engineer.

### 9.1 Rough sizing

- Arrangements: ~200 school-days × 1,200 schools = 240k arrangement rows/year.
- Arrangement entries: × ~10 substitutions/day avg = 2.4M rows/year.
- Timetable entries: 1,200 schools × ~600 cells = 720k rows, mostly stable.
- Teachers: 60k rows.
- Total 5-year DB size estimate: comfortably under 50 GB.

Postgres handles this on a small instance. No sharding. No read replicas until measured need. No queue system unless a specific workload proves it.

### 9.2 When to add infrastructure

Set trigger conditions now, so they don't become debates later:

- **Read replica** — when p95 read latency > 200ms sustained OR a reporting query blocks writes.
- **Queue (e.g. pg_boss)** — when a background job is added that runs > 30s OR needs retry semantics. Not before.
- **CDN in front of API** — when arrangement JSON endpoints exceed 500 req/s. Firebase Hosting already CDNs the SPA.
- **Split edge functions from web** — when function cold starts affect user-visible latency.

None of these are v2.0 features. They are earned by measurement.

### 9.3 Observability (must ship with v2.0, non-negotiable)

- Sentry (or equivalent) for frontend + edge functions. Every school-facing error must surface without a WhatsApp message.
- Structured logs on every AI call (§7.4).
- Uptime monitoring per school hostname/route (if per-school subdomains) or per environment (if single domain).
- Weekly automated "arrangement health" report per school: any day with 0 arrangements published, any teacher over cap, any unresolved conflict.

### 9.4 Storage

- Arrangement files: keep in existing `arrangements` bucket, path scoped by `school_id/session_id/date`.
- Timetable source files: new `timetables-source` bucket, private, retained forever for audit.
- Tutorials: unchanged.

### 9.5 Security posture (delta from v1)

- All v1 hardening carried forward (RLS, GRANTs, security-definer helpers, CSP headers).
- Add per-school data export (GDPR-adjacent hygiene) — read-only, admin-only, rate-limited.
- Add per-school data deletion procedure — soft delete with 30-day tombstone, then hard delete.
- Add audit log (`audit_events` table) recording every admin write. This is v1's D-03 promoted to v2 requirement.
- Second-person approval for destructive operations at above-school scope.

---

## 10. Alternatives considered and rejected

Recorded so they don't come back without new evidence.

- **Rewrite the frontend in Next.js for SSR.** Rejected. React + Vite + PWA is faster to iterate, cheaper to host, and there is no SEO or first-paint gain that justifies the rewrite cost.
- **Move off Lovable Cloud to raw Supabase or self-hosted Postgres.** Rejected (see ADR-002). We would lose the AI Gateway and the managed hosting for no gain at this scale.
- **Introduce a service mesh / microservices split.** Rejected. Single monolith + edge functions is correct up to ~10× current load. Splits are earned.
- **Replace the deterministic generator with an LLM.** Rejected. See §7.2.
- **Database-per-school (Option C in §4.1).** Rejected at KVS scale. Would win only if we ever had to host non-KVS tenants with strict isolation.
- **Adopt GraphQL.** Rejected. PostgREST via Supabase is enough. GraphQL adds a caching and auth-check surface that RLS handles for free today.
- **Native mobile apps.** Rejected. PWA covers badging, install, offline shell. Native triples release engineering.
- **A parent portal in v2.** Rejected. Scope creep. v3 at earliest.

---

## 11. Recommended implementation order

**Not a schedule. A dependency order.** Each step must be complete and reviewed before the next begins.

1. **Owner review of this document.** Approve, revise, or reject each section. Anything unresolved gets its own ADR before implementation.
2. **ADR pass.** One ADR per major decision: `ADR-005 multi-tenant model`, `ADR-006 org_unit tree`, `ADR-007 timetable ingestion pipeline`, `ADR-008 AI provider abstraction`, `ADR-009 migration strategy`, `ADR-010 role model`.
3. **v2 schema draft.** SQL only, no application code. Reviewed for RLS completeness and GRANT hygiene before any table is created in production.
4. **RLS test harness.** Cross-tenant tests written *before* any v2 table exists, run against the draft schema.
5. **Teacher management module.** First app-code milestone. Deliberately chosen: it's self-contained, high-value, and validates the schema on real data (KV No. 2 teachers).
6. **Room + accessibility module.** Second milestone. Small. Sets the pattern for reference data.
7. **v2 arrangement engine.** Port v1 rules to read from data instead of constants. Reuse `generator.test.ts` corpus verbatim as regression gate.
8. **Timetable ingestion pipeline.** Largest single milestone. Ship deterministic stages first (extract, normalize, validate); add AI interpret last so the fallback (manual) is proven.
9. **Governance + org_unit + role assignments.** Only after schools exist and the pilot works.
10. **Shadow mode for pilot school** (§8.1). 2–4 weeks.
11. **Cutover of pilot school. Onboard schools 2–5.**
12. **Observability, audit log, runbooks.** Must be live before school 6.
13. **v2.1** — scale hardening. Read replica if measured. Rate limiting. Backup drills.
14. **v2.2+** — nationwide rollout, one region at a time.

I would not commit calendar dates to any of these in this document.

---

## 12. Risks (ranked)

1. **RLS bug leaks across schools.** High impact, low probability with the test discipline in §4.5. This is *the* v2 risk to obsess over.
2. **Timetable ingestion fails on real KV layouts we haven't seen.** Medium impact, high probability without a diverse training set. Mitigation: manual-entry fallback is first-class, not a hidden path.
3. **Migration corrupts pilot school data.** High impact, medium probability without shadow-mode discipline. Mitigation: §8.1.
4. **Scope creep into student/parent/attendance modules.** Medium impact, high probability. Mitigation: §3.5 exists precisely to reject these.
5. **Overengineering (queues, microservices, k8s) before evidence.** Medium impact, medium probability. Mitigation: §9.2 trigger conditions.
6. **AI provider lock-in.** Low impact given §7.4. Documented, mitigated.
7. **Under-investment in observability at rollout.** Medium impact, medium probability. Mitigation: §9.3 is non-negotiable.
8. **Governance model too rigid or too loose.** Medium impact, low probability with §6's tree + role separation.

---

## 13. What I believe the owner may be overlooking

Said with respect, and only because the phase brief asked me to.

1. **Data privacy / retention policy is not a v2.5 problem.** The moment we ingest teacher data for schools we don't operate, we need a written retention & deletion policy. Draft it *before* onboarding school 2.
2. **Timetable source files are the most valuable dataset the project will ever accumulate.** They train the next generation of the ingestion pipeline. Retain them (with consent) from day one. Don't accidentally delete them "to save storage".
3. **The pilot school is a research asset, not just a customer.** Every quirk in KV No. 2 Delhi Cantt. Shift II's operations (Saturday CCA, Vijay/Anjali pair, Bharti Pandey) is representative of quirks other schools will have. Interview the Primary Administrator specifically about "things that don't fit the pattern" *before* designing the accessibility/constraints schema. That interview will change §3.3.
4. **KVS as an institution moves slowly.** Any assumption that a national rollout is a technical problem alone will be wrong. The governance model (§6) will need to match KVS's actual approval hierarchy — which we should confirm with someone inside KVS *before* ADR-006. Wrong governance shape = migration in year two.
5. **Bus factor.** Today, the project has one architect and one owner. Before v2 ships to a second school, at least one more engineer must be able to read this document and understand every ADR. The knowledge base makes that possible; onboarding must actually happen.
6. **v1 is still shipping while v2 is being designed.** Every new v1 feature is a v2 migration item. Consider a v1 feature freeze once ADR-005 is approved.
7. **"Nationwide" needs a definition.** All 1,200+ KVs? A subset opted-in? Mandated by KVS HQ? The rollout strategy depends entirely on which. This is a product question that needs an answer before ADR-009.

---

## 14. What comes out of this document

If approved:

- This file becomes the parent doc under `docs/v2/`.
- One ADR per §11 step 2 item.
- A follow-on document `docs/v2/DOMAIN_MODEL.md` with full ERD for §3.
- A follow-on document `docs/v2/INGESTION_PIPELINE.md` with per-stage contracts for §5.
- A follow-on document `docs/v2/MIGRATION_PLAN.md` with the full v1→v2 mapping for §8.
- No production code until ADRs 005–010 are approved.

If revised: revise, iterate, do not implement.

If rejected: name what to reject and what stays. This document is deliberately opinionated so that "reject" is a meaningful signal.

---

## 15. Cross-references

- v1 baseline: [../README.md](../README.md)
- v1 debt feeding v2 scope: [../TECH_DEBT_REGISTER.md](../TECH_DEBT_REGISTER.md)
- v1 limits driving v2 goals: [../KNOWN_LIMITATIONS.md](../KNOWN_LIMITATIONS.md)
- v1 roadmap section §3 (which this document supersedes for v2 scope): [../PRODUCT_ROADMAP.md](../PRODUCT_ROADMAP.md)
- Prior architectural decisions still in force: [../adr/](../adr/README.md)
- Engineering review that concluded v1: [../ENGINEERING_REVIEW_V1.md](../ENGINEERING_REVIEW_V1.md)
