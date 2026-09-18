---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ENGINEERING REVIEW — VERSION 1

> Final review of the KVS ARRANGO codebase and knowledge base at the end of the five-phase documentation initiative. Written for the owner as an honest, unhedged readout: what is ready, what is not, what to do before v1 launch, what to plan for v2. Grounded in the code and docs that exist on 2026-07-19.

## 1. Executive summary

**KVS ARRANGO is production-ready as a single-school application** for PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt. (Shift II). The core arrangement loop is stable, the UX is polished beyond what a school-internal tool usually demands, and the engineering discipline is now backed by a 25-document knowledge base that reflects the actual code — not aspiration.

**It is not ready to onboard a second school.** Three architectural facts prevent multi-tenancy today: no `schools` table, PGT rank encoded as a TypeScript name list, and rooms hardcoded in the generator. These are named in `TECH_DEBT_REGISTER.md` (D-01, D-02) and are the correct scope of a v2 architecture phase — not something to backdoor into v1.

**Before public v1 launch we recommend closing one P0 (D-04, admin gate on `apply_weekly_sub_counts`) and shipping four P2 hygiene items** (audit log, Sentry, Playwright smoke test, npm audit in CI). Everything else is safely deferrable.

**We recommend beginning the v2 architecture phase immediately after the two above are done.** The problems that make v1 fragile at scale are structural, not incremental, and the longer we run v1 in production the harder the migration becomes.

## 2. Documentation completeness

| Area | Coverage | Notes |
|------|----------|-------|
| Foundation (mission, constitution, architecture, standards) | Complete | Phase 1 + ADRs. |
| Data & Domain (schema, engine, auth, RLS, storage, API) | Complete | Phase 2. Grounded in live schema. |
| Experience Layer (design system, UX, components, a11y) | Complete | Phase 3. A1–A7 findings tracked. |
| Ops & Quality (perf, security, QA, testing, deploy, CI, git, changelog) | Complete | Phase 4. S1–S6 and Q1 findings tracked. |
| Forward-looking (roadmap, limits, debt, connectors) | Complete | Phase 5. |
| Runbooks (incident response, on-call, rollback drills) | **Gap** | Not written. See §5. |
| Data retention & privacy policy | **Gap** | Implicit today. Needed before nationwide. |
| Legal / ToS / DPA templates | **Gap** | Product concern; write when nationwide begins. |

The knowledge base is dense and cross-referenced. Every doc has YAML metadata; every finding has a stable identifier (S1..S6, Q1, A1..A7, D-01..D-17). This is materially above the bar for a v1 school tool.

## 3. Remaining architectural risks

Ordered by likelihood × blast radius.

1. **Multi-tenancy retrofit is not backwards-safe.** Every day v1 runs adds arrangement history that must be migrated. Start v2 planning now.
2. **PGT gate is a string match.** A single typo in a teacher rename breaks XI/XII assignments silently. Mitigation: audit log (D-03) at least makes silent breakage discoverable.
3. **No observability.** We have no idea what fails in production between owner check-ins. Sentry closes this in ~one hour of work.
4. **CSP was just added.** Real-device breakage is possible. Monitor `report-uri`-style browser console violations for one week. If a legitimate resource is blocked, widen precisely — don't unset headers.
5. **`PremiumVideoPlayer` bespoke code.** Cross-browser fragility. Low blast radius (tutorial only). Acceptable at v1.
6. **Weekly-cap function admin gate (D-04).** Live privilege-escalation surface. Close before public launch.
7. **No E2E test.** A route regression from a refactor won't be caught until a teacher reports it. Playwright smoke fixes this.

## 4. Technical debt prioritization for v1 launch

From `TECH_DEBT_REGISTER.md`, promoted for owner attention:

**Must close before public v1 launch (P0):**
- D-04 — `apply_weekly_sub_counts` admin gate.

**Strongly recommended (P1/P2, small):**
- D-03 — arrangement audit log.
- D-09 — Sentry error telemetry.
- D-10 — Playwright smoke test in CI.
- D-17 — `npm audit` step in CI.
- D-16 — deploy the queued `arrango-ai-assist` prompt fix (owner's call).

**Defer to v2 (large, structural):**
- D-01, D-02, D-07, D-08 — teacher rank, rooms table, timetable parser, academic sessions.

**Opportunistic (small, cosmetic or non-blocking):**
- D-11 dark mode palette, D-12 reduced-motion, D-13 brand triad extraction, D-14 video player tests, D-15 remove committed timetable JSON.

## 5. Readiness assessment for Version 1

### Green — ready
- Arrangement engine correctness (Saturday CCA, XI C pair, Harpreet XII A, Bharti Pandey accessibility, weekly caps).
- Authentication and access-status workflow.
- RLS on all user-facing tables with explicit GRANT hygiene.
- Firebase Hosting deploy pipeline with cache-buster, type-check, and now test gate + security headers.
- Custom video player, notification badge, PWA install.
- Design system consistency; no ad-hoc colors; mint/sage identity coherent across public pages.
- Documentation depth beyond what most v1 products carry.

### Yellow — ship-able with mitigation
- Manual QA coverage. The vitest suite covers the highest-value module (generator) but not routes/pages. Playwright smoke test would move this to green.
- Error visibility. Blind in production today. Sentry moves this to green.
- Audit trail. Absent. Feasible but not urgent for single-school; urgent for multi-school.

### Red — not ready for the stated future scope (multi-school)
- Multi-tenant data model.
- Timetable ingestion generality.
- Room and teacher master data.
- Per-school admin surface.
- Runbooks and on-call procedures.

For v1 (single school), the Red items are appropriately out of scope.

### Overall readiness

**For continued single-school production: Ready.**
**For public v1 launch to the pilot school as an officially blessed tool: Ready after D-04 and, ideally, D-09 + D-10.**
**For nationwide v2: Not ready — begin architecture phase.**

## 6. Recommendations before the next architectural milestone

1. **Close D-04 this week.** It is a two-line change and it is the only P0.
2. **Adopt Sentry and Playwright smoke tests in the next release cycle.** Both are named in `CONNECTOR_RECOMMENDATIONS.md`. Both take under a day. Both change our failure discovery from "teacher WhatsApp" to "GitHub email".
3. **Deploy the batched `arrango-ai-assist` prompt correction.** Owner's timing call.
4. **Freeze the v1 schema.** Nothing goes into `public` that we would not want to migrate. This makes the v2 migration harness tractable.
5. **Kick off the v2 architecture phase with a scoped design doc first.** Suggested working title: `docs/v2/ARCHITECTURE_PROPOSAL.md`. Cover, in order:
   - Multi-tenant data model with worked RLS examples.
   - School onboarding flow (self-serve vs KVS-provisioned).
   - Timetable ingestion pipeline (AI-first parser + validator + normalizer).
   - Teacher management module (ranks, subjects, availability).
   - Academic session model.
   - Governance and role hierarchy (KVS admin → regional admin → school primary admin → sub-admin → teacher).
   - Observability plan.
   - Migration harness v1 → v2.
6. **Do not begin v2 implementation until the design doc is reviewed and an ADR is written for each major decision.** The whole discipline of Phase 1–5 was to make the current system inspectable. v2 should be planned with the same discipline before a single line is written.
7. **Write two runbooks before nationwide.** `docs/runbooks/incident-response.md` and `docs/runbooks/rollback.md`. Small; large ROI when something breaks at 2 PM on a Monday.
8. **Establish a quarterly documentation refresh.** Every doc has a `Last Updated` field. If it hasn't moved in a quarter, either the doc is stable (good) or it is stale (bad) — the refresh is when we make that call.

## 7. What we deliberately did not do in Phase 1–5

Recorded so the discipline is visible:

- We did not change production behaviour except in three tightly-scoped, owner-approved changes: (a) the AI prompt correction (staged, not yet deployed), (b) the CI test-gate insertion, (c) Firebase security headers.
- We did not refactor code opportunistically. Every finding went into `TECH_DEBT_REGISTER.md` instead of a stealth PR.
- We did not invent architecture in the docs. Every claim is either a code reference or a labelled recommendation.
- We did not recommend tools by popularity. See `CONNECTOR_RECOMMENDATIONS.md` §"Avoid".

## 8. Sign-off

The engineering knowledge base initiative is complete. The system is ready for its next milestone — either a hardened v1 public launch or the start of the v2 architecture phase, in that order.

Owner decision points, in the order they need to be made:

1. Deploy the batched `arrango-ai-assist` prompt correction: **yes / hold**.
2. Close D-04 in the next slate: **yes / hold**.
3. Adopt Sentry + Playwright smoke tests before public v1: **yes / hold**.
4. Begin v2 architecture phase after (1)–(3): **yes / hold**.

Whichever the owner picks, the codebase is now legible enough for a second engineer to be onboarded cold. That was the point of this initiative.

## 9. Cross-references

- Complete phase index: [README.md](./README.md)
- All debt items: [TECH_DEBT_REGISTER.md](./TECH_DEBT_REGISTER.md)
- All limitations: [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md)
- Roadmap: [PRODUCT_ROADMAP.md](./PRODUCT_ROADMAP.md)
- External services considered: [CONNECTOR_RECOMMENDATIONS.md](./CONNECTOR_RECOMMENDATIONS.md)
- Decisions: [adr/](./adr/README.md)
