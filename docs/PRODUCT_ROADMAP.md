---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Product
---

# PRODUCT ROADMAP

> Where KVS ARRANGO is going. Scoped from what exists in the codebase today (`src/**`, `supabase/**`, `docs/**`) and the architectural risks named in Phase 1–4. Not a promise; a direction. Anything with a firm delivery date lives in the CHANGELOG, not here.

## 1. Current state (v1.x, single-school pilot)

- **Deployed to** one school: PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt. (Shift II).
- **Users**: ~50 teachers + 1 Primary Administrator + Sub-administrators.
- **Core loop working end-to-end**: teacher upload → AI review → arrangement generation → publish → student page + app badge notification.
- **Backend**: single-tenant Lovable Cloud (managed Supabase) with RLS.
- **Frontend**: React 18 + Vite SPA on Firebase Hosting, PWA-installable.
- **Documented risks blocking scale-out**: no schools table, PGT flag inferred from teacher name (`ARRANGEMENT_ENGINE.md`), hardcoded room list (`generator.ts`), single timetable per project (`useTimetableSync`), no audit log for administrative overrides.

Version 1 is stable enough for daily production use at one school. It is architecturally **not** ready for a second school without an explicit multi-tenant migration — this is called out honestly in `SYSTEM_ARCHITECTURE.md` §Known limitations.

## 2. Near-term (next 1–2 release cycles, still v1)

Ordered by production impact, not effort.

1. **CI test gate + security headers** *(shipped this phase)*. Baseline hygiene.
2. **RLS/RPC hardening** — close findings S2 (`apply_weekly_sub_counts` admin gate), S5 (headers, now done), Q1 (CI tests, now done). See `SECURITY.md`, `QA_STANDARDS.md`.
3. **PGT flag as data, not string match** — add `teachers.rank` column, backfill from current heuristic, keep the string-matcher as a fallback for one release. Unblocks XI/XII classes without teacher-name gymnastics.
4. **Rooms table** — replace hardcoded `ROOMS` array in `generator.ts` with a DB-backed list keyed by school. Precondition for multi-school.
5. **Audit log for arrangement drafts** — record every substitute override with actor, before/after, timestamp. Precondition for accountability at scale (see `ADR-003`).
6. **Playwright smoke test in CI** — 60-second flow: sign in → view student page → assert an arrangement renders. Guards regressions the vitest suite can't reach.
7. **Sentry (or equivalent) error reporting** — see `CONNECTOR_RECOMMENDATIONS.md`. Without runtime error telemetry, we ship blind at scale.

Everything above is small, additive, and does not require a schema-level tenancy migration.

## 3. Mid-term (v2, National Platform Architecture — planning starts after knowledge base signoff)

Explicitly deferred by the owner until Phase 5 is signed off. Full planning happens in a dedicated architecture phase; this section names the shape, not the design.

Themes:

- **Multi-tenant by construction.** A `schools` table becomes the root of the domain. Every downstream table gets a `school_id` FK; every RLS policy scopes by `school_id ∈ auth.jwt().school_ids`. Not retrofittable safely — v2 is a fresh schema with a v1→v2 migration harness.
- **Intelligent timetable ingestion.** Replace the current template-locked `parse-timetable-ai` with a multi-format understanding layer: PDF, Excel (any layout), photo of a printed timetable. Output normalized to the v2 schema. AI is the parser, the schema is the contract.
- **Dedicated Teacher Management module.** Ranks, subjects, room assignments, leaves, working days, and availability windows as first-class data — not implied from timetable rows.
- **School onboarding workflow.** A guided flow: create school → assign Primary Administrator → import timetable → invite teachers. Zero-terminal, self-service.
- **Academic session model.** Explicit `academic_year` and `term` boundaries. Timetables version per session. Archival is a first-class operation.
- **AI-assisted timetable validation.** After ingestion, an AI pass flags contradictions (same teacher two rooms, missing subject codes, orphan classes) before the timetable is accepted.
- **Scalability primitives.** Read-through cache for the arrangement generator hot path; per-school worker queues if arrangement volume warrants; observability stack (traces + metrics + logs).
- **Governance.** A KVS-level super-admin surface distinct from a school's Primary Administrator. Region → cluster → school hierarchy modeled explicitly.

Non-goals for v2: mobile-native app (PWA continues), parent-facing portal, ERP integration. Each is a v3 conversation.

## 4. Long-term (v3+, speculative)

Named so the v2 design does not accidentally close doors:

- Parent-facing arrangement view with subject-level notifications.
- KVS-wide analytics (substitution load by region, teacher fairness index).
- Inter-school teacher exchange for chronic shortages.
- Public API for KVS ERP interop.
- Offline-first arrangement viewing on low-connectivity days.

## 5. Non-roadmap (explicitly not planned)

Recorded so we don't re-litigate:

- Native iOS/Android app. PWA covers the badging + install use case; a native build triples release engineering cost.
- Migrating off Lovable Cloud. See `ADR-002`.
- Migrating off Firebase Hosting. See `ADR-001`.
- Introducing a second frontend framework. React 18 + Vite stays.
- A visual timetable editor. Out of scope; timetables are ingested, not authored, in KVS ARRANGO.

## 6. How this document is maintained

- Section 1 (current state) is refreshed at every major release.
- Sections 2–3 are refreshed after each architecture review (quarterly cadence recommended once we hit v2).
- Section 4 is intentionally loose. Items graduate to §3 only when a design conversation starts.
- Deletions are fine — the roadmap is a plan, not a log. Historical intent lives in `docs/adr/` and `CHANGELOG.md`.

## 7. Cross-references

- [PROJECT_BIBLE.md](./PROJECT_BIBLE.md) — mission and non-negotiables
- [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) — current architecture and its known limits
- [TECH_DEBT_REGISTER.md](./TECH_DEBT_REGISTER.md) — prioritized debt gating v2
- [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) — what today's system explicitly cannot do
- [CONNECTOR_RECOMMENDATIONS.md](./CONNECTOR_RECOMMENDATIONS.md) — external services considered
- [adr/](./adr/README.md) — decisions that shape both today's system and v2
