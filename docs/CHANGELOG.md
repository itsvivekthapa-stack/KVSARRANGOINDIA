---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# CHANGELOG

> Human-readable log of user-visible changes to KVS ARRANGO. Not a git log — commits are already in GitHub. This file records the moments the product materially changed for teachers, admins, or the primary administrator.
>
> Seeded from chat history and commit summaries on 2026-07-19. Add a new dated entry for every meaningful release; skip trivial refactors.

## Format

Each release is dated (`YYYY-MM-DD`) and grouped by intent:
- **Added** — new capability
- **Changed** — behaviour or UX shift
- **Fixed** — bug corrected
- **Security** — auth, RLS, RPC, storage
- **Docs** — knowledge-base updates worth calling out

Reference ADRs where a decision was recorded.

---

## Unreleased

- **Docs:** Phase 5 knowledge base — PRODUCT_ROADMAP, KNOWN_LIMITATIONS, TECH_DEBT_REGISTER, CONNECTOR_RECOMMENDATIONS, ENGINEERING_REVIEW_V1. Engineering knowledge base initiative complete.
- **Security:** Standard production headers added to Firebase Hosting — HSTS (1 year, includeSubDomains, preload), conservative CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy. Closes finding S5. Monitor CSP violations for one release before tightening.
- **CI/CD:** Test suite (`npm test -- --run`) now runs between type-check and build in the deploy workflow. Closes finding Q1 / D-05.
- **Docs:** Phase 4 knowledge base — PERFORMANCE_GUIDE, SECURITY, QA_STANDARDS, TESTING_GUIDE, DEPLOYMENT, CI_CD, GITHUB_WORKFLOW, CHANGELOG (this file).
- **Fixed (prompt, not behaviour):** `arrango-ai-assist` system prompt corrected — lunch falls between P4 and P5, not on them. Redeploy deliberately deferred, batched by owner.

## 2026-07-19 — Documentation base (Phase 1 → 3)

- **Docs:** Phase 3 shipped — DESIGN_SYSTEM, UI_UX_GUIDELINES, COMPONENT_LIBRARY, ACCESSIBILITY. Cross-referenced against real tokens, animations, components, and WCAG findings.
- **Docs:** Phase 2 shipped — DATABASE_ARCHITECTURE, ARRANGEMENT_ENGINE, AUTHENTICATION, AUTHORIZATION_AND_PERMISSIONS, STORAGE, API_DOCUMENTATION. All grounded in the live schema and code.
- **Docs:** Phase 1 shipped — PROJECT_BIBLE, ENGINEERING_CONSTITUTION, SYSTEM_ARCHITECTURE, CODING_STANDARDS. Introduced YAML metadata headers on every doc and the `docs/adr/` directory (ADR-001 … ADR-004).

## 2026-07-17 — Maintenance window + notification badge polish

- **Added:** app icon badge (`navigator.setAppBadge()`) with a canvas-drawn favicon fallback. Auto-clears when the Student page is viewed. Backed by `useAppBadgeWatcher`.
- **Changed:** Maintenance gate target aligned to Friday, July 17, 2026, 12:10 PM IST. Version-guarded via `localStorage` so returning users pick up the countdown correctly.
- **Changed:** `MaintenanceGate` wordmark rendered in Archivo Black with transparent fill + 1.5 px stroke; footer illustrations reduced in size.

## 2026-07-16 — Homepage & Student redesign (mint/sage theme)

- **Changed:** Home and Student pages rebuilt on the mint/sage visual direction with a visual-first hero and a "powered by" marquee (Firebase, Cloudflare, Meta, Arrango — monochrome logos, consistent height).
- **Fixed:** PM SHRI → KVS → ARRANGO logo triad restored on Student; mobile header switched to vertical stack + pill nav to prevent text clipping.
- **Changed:** Footer credit line updated to v1.1.23; redundant "STUDENT / ADMIN" subtitles removed on Home.

## 2026-07-15 — Premium video player + tutorial system

- **Added:** `PremiumVideoPlayer` — fully custom, hardware-accelerated player with glassmorphism controls, double-tap ±10 s, keyboard shortcuts, Picture-in-Picture, persisted volume, and Netflix-caliber timeline scrubber (`kvs-hueDrift` / `kvs-sheen` / `kvs-pulse`).
- **Added:** admin tutorial upload flow (`TutorialUpload.tsx`) using `tus-js-client` for large-file support against a private storage bucket. Custom player mounted at `/admin/tutorial`.
- **Fixed:** mute/unmute restores previous volume reliably across desktop and mobile.

## 2026-07-14 — Draft arrangement workflow

- **Added:** Draft Arrangement System available to the Primary Administrator only. Open, edit, and publish substitute changes without altering the original uploader's attribution. See [ADR-003](./adr/ADR-003-draft-arrangement-workflow.md).
- **Added:** `open_arrangement_draft`, `publish_arrangement_draft`, `discard_arrangement_draft` RPCs — full audit trail preserved on discard.
- **Changed:** Weekly load ledger (`apply_weekly_sub_counts`) invoked after publish when substitute assignments change.

## 2026-07-13 — Accessibility rule: Ms. Bharti Pandey

- **Added:** permanent accessibility bias in the arrangement generator — `MS. BHARTI PANDEY (TGT SCIENCE)` is prioritized for ground-floor rooms (excluding G13) due to a leg disability. Encoded as a `+400` penalty against upper-floor rooms in `generator.ts`.

## 2026-07-12 — Saturday CCA + XI C practical rules

- **Added:** Saturday CCA rules — 12A CCA (P7/P8) prefers Harpreet; if absent, a PGT-only substitute; for bare `CLA` universal periods, a preferred class-teacher pool is applied.
- **Added:** if Vijay Varma is absent, Anjali Varma is preferred for the XI C practical.
- **Changed:** PGT-only gate hardened for all XI/XII classes — TGTs never substitute senior classes. See [ADR-004](./adr/ADR-004-weekly-substitution-caps.md) and ARRANGEMENT_ENGINE.

## 2026-07-11 — Full timetable PDF + roster updates

- **Added:** professional A4 landscape timetable PDF generated from `src/lib/timetable-data.json`.
- **Changed:** teacher roster updates for PM SHRI KV No. 2 Delhi Cantt. (Shift II).

## 2026-07-10 — Access-request rejection + cooldown

- **Added:** primary administrator can reject an access request with a reason (`reject_admin_access` RPC).
- **Added:** users on `/pending-approval` see the rejection reason and can resubmit a note.
- **Changed:** 2-minute cooldown enforced between access requests, from the greater of `access_requested_at` and `access_reviewed_at`.
- **Changed:** "super admin" renamed to **Primary Administrator** across the UI.

## 2026-07-05 — CI/CD to Firebase Hosting

- **Added:** GitHub Actions workflow (`firebase-deploy.yml`) that type-checks, builds, verifies artifacts, and deploys to Firebase Hosting on every `main` push. See [ADR-001](./adr/ADR-001-firebase-hosting.md) and [CI_CD.md](./CI_CD.md).
- **Added:** `app-version.json` cache-buster; client version watcher (`src/lib/appVersion.ts`) hard-reloads once when a new version is detected.

## 2026-07-01 — Foundation

- **Added:** Lovable Cloud backend (managed Supabase). See [ADR-002](./adr/ADR-002-lovable-cloud-backend.md).
- **Added:** authentication (email/password + Google OAuth), profiles, `user_roles` table, `has_role` security-definer function.
- **Added:** arrangement engine (`generator.ts`, `timetable.ts`, `weeklyLoad.ts`), upload flow, arrangement sheet UI.

---

## How to add an entry

1. On any release-worthy change, prepend a new dated section under **Unreleased** using one or more of the group headings above.
2. On deploy, move the Unreleased items into a new dated release section.
3. Keep bullets short — one line, teacher-facing when possible.
4. Link ADRs and docs, not commit SHAs.
