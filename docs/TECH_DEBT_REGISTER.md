---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# TECHNICAL DEBT REGISTER

> A prioritized, honest ledger of debt in the KVS ARRANGO codebase. Every item is grounded in a specific file, table, policy, or workflow. Every item names its cost of carry, cost of fix, and blast radius on repayment. This register is the input to release planning — not a wishlist.

## Priority definitions

- **P0 — Ship-blocker.** Production risk or user-visible breakage risk. Fix before the next release cycle.
- **P1 — High.** Not breaking today, but blocks v2, or compounds silently. Fix in the near-term slate.
- **P2 — Medium.** Quality-of-life or hygiene. Fix opportunistically.
- **P3 — Low.** Nice-to-have. Fix when the surrounding code is touched anyway.

## Register

### D-01 — Teacher rank encoded as string list (P1)

**Where.** `src/lib/generator.ts` — `PGT_NAMES`, `SAT_CCA_PREFERRED_POOL`, `SAT_CCA_HOME_CLASS_BY_TEACHER`.
**What.** PGT/TGT rank and CCA eligibility are inferred by name matching.
**Cost of carry.** Every teacher add/rename is a code change; multi-school is impossible.
**Cost of fix.** Small: add `teachers.rank` enum column, backfill from current lists, keep matcher as one-release fallback.
**Blast radius on repayment.** Touches generator scoring path — must re-run engine tests + shadow a real weekly cycle.
**References.** `ARRANGEMENT_ENGINE.md` §PGT gate, `KNOWN_LIMITATIONS.md` §2.

### D-02 — Rooms are a hardcoded array (P1)

**Where.** `src/lib/generator.ts` — `ROOMS` constant; accessibility bias references `G13` as a literal.
**What.** Room list, floor mapping, and accessibility exclusions live in TypeScript.
**Cost of carry.** School reshuffle = redeploy. Cannot onboard a second school.
**Cost of fix.** Medium: new `rooms` table (id, code, floor, is_accessible, school_id-nullable-for-v1), migration to backfill, generator reads from Supabase at boot.
**Blast radius.** Generator + timetable import + Bharti Pandey rule. Full engine test + manual QA pass required.
**References.** `KNOWN_LIMITATIONS.md` §3.

### D-03 — No audit log for administrative overrides (P1)

**Where.** `src/pages/admin/ArrangementDraft.tsx` (draft edits), `src/pages/admin/Upload.tsx` (publishes).
**What.** Manual substitutions and publishes are not recorded with actor/before/after.
**Cost of carry.** No accountability when a wrong assignment is contested. Compounds at scale.
**Cost of fix.** Small-medium: new `arrangement_audit` table (actor_id, arrangement_id, action, before_json, after_json, at); RLS scoped to Primary Administrator read; write from RPC.
**Blast radius.** Additive — no behaviour change.
**References.** `ADR-003`, `KNOWN_LIMITATIONS.md` §7.

### D-04 — `apply_weekly_sub_counts` lacks admin gate (P0)

**Where.** `supabase/functions` + the SQL function of the same name.
**What.** Callable by any authenticated user; should be Primary Administrator only.
**Cost of carry.** Privilege-escalation surface for weekly-count manipulation.
**Cost of fix.** Trivial: add `if not is_admin(auth.uid()) then raise exception` at the top.
**Blast radius.** None if callers are already admins in practice.
**References.** `SECURITY.md` finding S2.

### D-05 — No CI test gate (resolved this phase, kept for history) (P2)

**Where.** `.github/workflows/firebase-deploy.yml`.
**What.** Test suite was not run before deploy. Fixed 2026-07-19 by inserting `npm test -- --run` between type-check and build.
**Status.** Closed.

### D-06 — Missing security headers on Hosting (resolved this phase, kept for history) (P2)

**Where.** `firebase.json`.
**What.** HSTS, CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy not set. Added conservatively 2026-07-19.
**Status.** Closed. Monitor CSP violations in browser console for one release; tighten from there.

### D-07 — Timetable parser locked to one school's template (P1 — but v2-scope)

**Where.** `supabase/functions/parse-timetable-ai/index.ts`.
**What.** Prompt and post-processing assume KV No. 2 Delhi Cantt. Shift II layout.
**Cost of carry.** Cannot onboard a second school.
**Cost of fix.** Large. Belongs in v2 (intelligent ingestion).
**Blast radius on repayment.** Large. Redesign, not refactor.
**References.** `PRODUCT_ROADMAP.md` §3.

### D-08 — Single timetable, no academic-session model (P1 — v2-scope)

**Where.** `src/lib/timetableStore.ts`, `useTimetableSync`, `timetables` table.
**What.** No `academic_year` / `term` columns; new timetable overwrites old.
**Cost of carry.** Historical arrangements cannot be reconstructed against their generating timetable.
**Cost of fix.** Large. v2 schema.
**References.** `KNOWN_LIMITATIONS.md` §4.

### D-09 — No runtime error telemetry (P2)

**Where.** Frontend has no error reporter; edge function errors sit in Supabase logs.
**Cost of carry.** Production breakage discovered via user complaints.
**Cost of fix.** Small: add Sentry (see `CONNECTOR_RECOMMENDATIONS.md`).
**Blast radius.** None.

### D-10 — No Playwright smoke test in CI (P2)

**Where.** `.github/workflows/firebase-deploy.yml`.
**What.** Unit tests run, but no end-to-end validation of the deployed bundle.
**Cost of fix.** Medium: add a headless Playwright job that boots the built app and asserts the student page renders.
**References.** `QA_STANDARDS.md` finding Q1.

### D-11 — Dark mode partially wired (P3)

**Where.** `tailwind.config.ts` enables `dark:`, `src/index.css` has no dark palette.
**Cost of carry.** Toggling `.dark` today breaks contrast.
**Cost of fix.** Small: define dark HSL tokens; audit one page at a time.
**References.** `DESIGN_SYSTEM.md`.

### D-12 — `prefers-reduced-motion` partially honoured (P3)

**Where.** `src/index.css` handles some animations; `PremiumVideoPlayer` custom animations do not.
**Cost of fix.** Small: extend the reduced-motion media query block.
**References.** `ACCESSIBILITY.md` A4.

### D-13 — Logo triad order hardcoded in three places (P3)

**Where.** `Student.tsx`, `Index.tsx`, `SiteHeader.tsx`.
**What.** PM SHRI → KVS → ARRANGO ordering repeated as JSX.
**Cost of fix.** Trivial: extract to a `<BrandTriad />` component.

### D-14 — `PremiumVideoPlayer` is bespoke and untested (P3)

**Where.** `src/components/PremiumVideoPlayer.tsx`.
**What.** Custom scrubber, custom volume logic, custom keyboard bindings; no tests.
**Cost of carry.** Every browser change is a manual QA cycle.
**Cost of fix.** Medium: introduce a smoke test with a stub video element; long-term evaluate `vidstack` (see `CONNECTOR_RECOMMENDATIONS.md`).

### D-15 — Timetable data JSON committed to source (`src/lib/timetable-data.json`) (P2)

**Where.** Repo root.
**What.** Seed timetable is committed as JSON; also lives in DB.
**Cost of carry.** Two sources of truth; JSON drifts.
**Cost of fix.** Small: move to a one-shot seed script; delete the JSON.
**Blast radius.** Import flow — must confirm no page reads from the file directly.

### D-16 — `arrango-ai-assist` prompt correction not yet deployed (P2)

**Where.** `supabase/functions/arrango-ai-assist/index.ts`.
**What.** Lunch-period wording fixed in source; deploy deferred by owner to batch with Phase 5 finish.
**Cost of carry.** Advisory text is slightly wrong in AI output.
**Cost of fix.** One deploy command when owner authorizes.

### D-17 — No dependency vulnerability scan in CI (P2)

**Where.** `.github/workflows/firebase-deploy.yml`.
**What.** No `npm audit --production` gate.
**Cost of fix.** Small: add an audit step with `--audit-level=high` and `continue-on-error: true` initially, then tighten.
**References.** `SECURITY.md` finding S6.

## Prioritization for v1 launch

**Must-do before public v1 launch:** D-04.
**Should-do:** D-03, D-09, D-10, D-17.
**Can-defer to v2:** D-01, D-02, D-07, D-08.
**Opportunistic:** D-11, D-12, D-13, D-14, D-15, D-16.

## How to close an item

1. Open a change that references the D-number in the commit summary.
2. Update or remove the entry here — closed items stay for one quarter for history, then delete.
3. If the fix required an architectural choice, write an ADR under `docs/adr/`.
4. If the fix changed observable behaviour, add a `CHANGELOG.md` entry.

## Cross-references

- [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md)
- [SECURITY.md](./SECURITY.md)
- [QA_STANDARDS.md](./QA_STANDARDS.md)
- [PRODUCT_ROADMAP.md](./PRODUCT_ROADMAP.md)
