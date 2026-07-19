---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# QA STANDARDS

> The definition of "done" for KVS ARRANGO. This document codifies the owner-mode QA report contract that the memory index already treats as a Core rule. Every material change ends with a report matching §2 — no exceptions.

## 1. Definition of done

A feature or fix is only "done" when **all** hold:

1. It solves the user's stated problem end-to-end (frontend + backend + storage).
2. A first-time teacher can use it without training.
3. It remains reliable after unrelated future changes (there is either a test or an explicit "why no test" note).
4. Normal flows, edge cases, permissions, validation, responsiveness, loading states, and error handling all behave.
5. No regressions in adjacent surfaces sharing state, routes, or storage.

"Compiled successfully" and "type-check passed" are necessary but never sufficient.

## 2. The QA report contract

Every closing message on a build task must contain a report shaped like this (adapt section names, not sections):

- **Scope** — what was in and out of scope in one line.
- **Scenarios tested** — bulleted list of the flows exercised, with the surface used (unit test / manual click / Playwright / SQL read).
- **Bugs discovered** — new issues surfaced during the pass.
- **Bugs fixed** — the ones addressed this turn (with severity).
- **Files modified** — grouped by area.
- **Edge cases verified** — explicit list; if a case was skipped, say why.
- **Regression testing performed** — what neighbouring code was checked, and how.
- **Known limitations / assumptions** — what could still fail, so the next engineer isn't surprised.

If a section is empty, write "None" — never omit it. If something was not tested, say so plainly; do not imply coverage that doesn't exist. **Create evidence, not confidence.**

## 3. Testing pyramid

KVS ARRANGO's realistic pyramid, not the textbook one:

| Layer | Tool | When to add |
|-------|------|-------------|
| Unit — arrangement engine | `vitest` (`src/lib/generator.test.ts`) | Any change to `generator.ts`, `timetable.ts`, weekly-load logic |
| Unit — pure utilities | `vitest` | `fuzzy.ts`, `weeklyLoad.ts`, `arrangoExport.ts` when logic added |
| Component | `@testing-library/react` under `vitest` | Any component with branching UI logic (`PremiumVideoPlayer`, `PasswordInput`) |
| RPC contract | Deno test against a scratch project | Any new `SECURITY DEFINER` function — validates the auth gate + happy path |
| Manual — Playwright driven by the assistant | See CODING_STANDARDS + `<browser-use>` skill | Every UI-facing change, before claiming done |

There is no end-to-end suite pinned to CI today. **Finding Q1:** add a smoke Playwright test (Home renders, Student page renders, `/auth` renders) that runs in the same GitHub Actions job before deploy. If it fails, deploy is skipped. Escalated to TECH_DEBT.

## 4. What "tested" means, per surface

- **Arrangement engine change:** MUST run the audit harness (`scripts_test-arr.ts` and/or `generator.test.ts`) and diff before/after outputs for the last two teaching days. Any change in output that isn't the intended one is a regression.
- **RLS or RPC change:** MUST be verified with three roles — anonymous, authenticated non-admin, admin — using `supabase--read_query` or a curl against PostgREST. Never rely on the UI gate.
- **UI change:** MUST be verified with a Playwright screenshot at the target viewport(s) — not just visual inspection of dev tools. See `<browser-use>` skill in the engineering constitution.
- **Migration:** MUST include `GRANT` statements for any new public table and pass `supabase--linter` with no new critical warnings.
- **Edge function change:** MUST be tested with `supabase--curl_edge_functions` against the deployed function, not just re-read.

## 5. Migration & schema QA checklist

Copy this into every PR that touches SQL:

- [ ] `CREATE TABLE` in `public` schema is immediately followed by `GRANT`.
- [ ] `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` is in the same migration.
- [ ] At least one `CREATE POLICY` covers the intended access pattern.
- [ ] No policy queries `user_roles` directly — always via `has_role()`.
- [ ] Any new `SECURITY DEFINER` function has `SET search_path = public` and an explicit auth check.
- [ ] `supabase--linter` returns no new critical findings.
- [ ] Backfill written for existing rows if a NOT NULL column is added.

## 6. Release QA (per deploy)

CI does the mechanical checks (type-check, build, artifact verification). A human review must additionally confirm:

1. **Arrangement generation** for tomorrow still produces a valid sheet (`generator.test.ts` green).
2. **Auth flows** — sign in, sign up (should land on `/pending-approval`), forgot password path work end-to-end.
3. **Draft publish** — open a random published arrangement, open a draft, tweak one cell, publish, discard second draft (should require confirmation).
4. **Maintenance gate** does not trigger unless the target window matches (check the constant).

If any of these regress, roll back — do not hotfix in prod.

## 7. Bug triage

- **P0 (rollback-worthy):** teachers can't view today's arrangement; admin can't publish; auth is broken; data corruption.
- **P1:** feature broken on a supported device; RLS lets the wrong role read; performance regression >20% on hot path.
- **P2:** cosmetic in a common flow; slow but working; accessibility violation ≥ Medium.
- **P3:** cosmetic in a rare flow; nice-to-have.

Bugs found during any pass get a P-level in the QA report even if not fixed that turn. P0/P1 must never sit in TECH_DEBT — they either get fixed or explicitly deferred by the owner.

## 8. What we deliberately do not test

Documented so no one adds them without discussion:

- Cross-browser matrix beyond Chrome/Firefox/Safari current — KVS teachers are on modern devices.
- Load / stress testing — the internal-tool scale doesn't warrant it yet. Revisit if we go multi-KV.
- Full visual regression suite (Chromatic / Percy) — costly for a small team.

## 9. Findings from this pass

| ID | Severity | Description | Escalated to |
|----|----------|-------------|--------------|
| Q1 | Medium | No CI smoke test blocks bad deploys | TECH_DEBT (Phase 5) |
| Q2 | Low | Only one unit test file exists (`generator.test.ts` + `example.test.ts`) — real coverage is nil for hooks, utilities, and components | TESTING_GUIDE §Roadmap |
| Q3 | Low | No RPC contract tests — auth gates rely on manual verification | TESTING_GUIDE §Roadmap |

## 10. Cross-references

- Detailed test setup + examples: [TESTING_GUIDE.md](./TESTING_GUIDE.md)
- Owner-mode rule origin: [ENGINEERING_CONSTITUTION.md](./ENGINEERING_CONSTITUTION.md)
- Deploy verification: [DEPLOYMENT.md](./DEPLOYMENT.md)
