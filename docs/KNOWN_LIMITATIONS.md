---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# KNOWN LIMITATIONS

> What KVS ARRANGO cannot do today, said plainly. Every entry is a fact about the shipped code, not a wishlist. If a limitation has a fix planned, it links to the roadmap or the tech-debt register; otherwise it is an intentional scope boundary.

## 1. Multi-tenancy

**Limit.** The system serves exactly one school. There is no `schools` table; no row in the database carries a `school_id`. RLS policies scope by user role, not by tenant.

**Impact.** Onboarding a second school today would require either a full second Lovable Cloud project (viable but doubles ops) or a schema migration (safer long-term).

**Status.** Intentional for v1. Addressed in v2 planning — see `PRODUCT_ROADMAP.md` §3.

## 2. PGT/TGT rank inferred from teacher name

**Limit.** `src/lib/generator.ts` decides PGT eligibility (needed for XI/XII classes) by string-matching teacher names against known lists (`PGT_NAMES`, `SAT_CCA_PREFERRED_POOL`, `SAT_CCA_HOME_CLASS_BY_TEACHER`).

**Impact.** Adding a teacher requires editing TypeScript. Renaming a teacher risks silently dropping PGT eligibility. Cannot generalize across schools.

**Status.** Documented as `TECH_DEBT_REGISTER.md` D-01 (High). Data-backed `teachers.rank` planned in the next release cycle.

## 3. Rooms are hardcoded

**Limit.** The room list (`G1`–`G13`, `F1`–…) is a TypeScript constant in `generator.ts`. Bharti Pandey accessibility bias references `G13` as an exclusion by literal string.

**Impact.** Any room reshuffle at the school is a code change. Cannot serve a second school without a rewrite.

**Status.** `TECH_DEBT_REGISTER.md` D-02 (High). Rooms table planned as v2 precondition.

## 4. Single timetable per project

**Limit.** `useTimetableSync` and `timetableStore` assume one active timetable at a time. There is no notion of academic year, term, or historical timetables.

**Impact.** A mid-year timetable change overwrites the previous one; historical arrangements cannot be reconstructed against the timetable that produced them.

**Status.** Academic-session model is a v2 theme. See `PRODUCT_ROADMAP.md` §3.

## 5. AI arrangement reviewer is advisory only

**Limit.** `supabase/functions/arrango-ai-assist` returns commentary; it does not block publish. Its knowledge of lunch periods was recently corrected (edit staged, not yet redeployed by owner request).

**Impact.** A bad arrangement can be published if the human reviewer ignores the AI note. Acceptable — human is the source of truth.

**Status.** Working as designed. No change planned.

## 6. Timetable parser is template-locked

**Limit.** `parse-timetable-ai` expects the KV No. 2 Delhi Cantt. Shift II layout. Other schools' PDFs may parse partially or fail silently.

**Impact.** Blocks any multi-school pilot. Named as a v2 theme.

**Status.** Intelligent-ingestion overhaul planned in v2.

## 7. No audit log

**Limit.** Draft arrangement overrides (Primary Administrator swapping substitutes) do not record actor/before/after. Arrangement publishes do not record actor.

**Impact.** No post-hoc accountability when a wrong substitute is assigned. Fine at 50 teachers, painful at 500.

**Status.** `TECH_DEBT_REGISTER.md` D-03 (High). Planned for near-term.

## 8. No runtime error telemetry

**Limit.** Frontend errors surface only to the user's console. Edge function failures surface to Supabase logs, but nobody polls them.

**Impact.** We learn about production breakage from teacher WhatsApp messages.

**Status.** Sentry (or equivalent) recommended in `CONNECTOR_RECOMMENDATIONS.md`. Adoption pending.

## 9. Notifications: badge only, no push

**Limit.** The badge feature uses `navigator.setAppBadge()` with a favicon fallback. There is no push notification when a new arrangement is published; the badge only updates when the app is opened.

**Impact.** Teachers must open the app to see they've been assigned. Working as intended — the product deliberately avoids Web Push complexity for v1.

**Status.** Push notifications are a v3 conversation. Not planned for v2.

## 10. Accessibility gaps A1–A7

**Limit.** Documented in `ACCESSIBILITY.md`. Includes partial `prefers-reduced-motion` support and video-player focus-trap edge cases.

**Impact.** Below WCAG 2.1 AA on the specific findings.

**Status.** Each has a remediation note in `ACCESSIBILITY.md`. Ship as capacity allows.

## 11. Weekly substitution caps are advisory

**Limit.** `ADR-004` established weekly-count nudges via `apply_weekly_sub_counts`. They influence scoring but do not hard-block over-assignment.

**Impact.** In degenerate weeks the same teacher can still be picked repeatedly if no alternative satisfies hard constraints.

**Status.** Working as designed. Escalating a soft cap to hard requires a fallback strategy — deferred.

## 12. No i18n

**Limit.** UI copy is English-only. School names and class labels are Hindi/English mixed but treated as opaque strings.

**Impact.** Nationwide rollout will demand Hindi + regional language support.

**Status.** Deferred to v2 scope discussion.

## 13. No offline mode

**Limit.** PWA installs and caches static assets, but arrangement data requires network.

**Impact.** A school with intermittent connectivity sees an empty page.

**Status.** Long-term item. Requires domain-level thinking about stale-arrangement correctness.

## 14. Dark mode not palette-complete

**Limit.** Tailwind's `dark:` variant is wired but no dark-mode HSL palette is defined in `index.css`. Toggling `.dark` today produces broken contrast.

**Impact.** Cannot ship a dark theme without a palette pass.

**Status.** `DESIGN_SYSTEM.md` §Exceptions. Not on the near-term roadmap.

## 15. Cross-references

- [PRODUCT_ROADMAP.md](./PRODUCT_ROADMAP.md) — what we plan to do about these
- [TECH_DEBT_REGISTER.md](./TECH_DEBT_REGISTER.md) — prioritized remediation
- [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) — where these limits live in the architecture
