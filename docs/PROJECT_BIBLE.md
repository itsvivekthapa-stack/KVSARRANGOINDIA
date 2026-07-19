---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# PROJECT BIBLE — KVS ARRANGO

> The single answer to "what is this thing, who is it for, and what must never break."
> If a decision contradicts this document, either the decision is wrong or this document is out of date. There is no third option.

## 1. What KVS ARRANGO is

KVS ARRANGO is a production web application that generates, publishes, and distributes the **daily teacher-arrangement sheet** for a Kendriya Vidyalaya. When a teacher is absent, the app decides which available teacher covers each of that teacher's periods, publishes a signed arrangement, and makes it instantly visible to every teacher on their phone.

It replaces the manual paper-and-WhatsApp process that a duty in-charge used to do by hand every morning before assembly.

The name "Arrango" is from the Greek root *arrangō* — "to arrange, to order." The app is the operational arm of that word.

## 2. Who it is for

Three real user roles, mapped 1:1 to database roles in `public.user_roles`:

| Role | DB value | What they do |
|------|----------|--------------|
| **Primary Administrator** | `super_admin` | The duty in-charge / vice-principal. Owns the timetable, approves admins, publishes arrangements, edits published sheets via the Draft system, resets weekly counters. Exactly one per school (today). |
| **Administrator** | `admin` | Trusted teachers who can generate and publish arrangements but cannot promote others or edit already-published sheets. |
| **Pending Administrator** | `pending_admin` | A newly signed-up user waiting for the Primary Administrator to approve or reject. Cannot access any admin route. |
| **Student / Teacher (public)** | — no auth needed | Anyone visiting `/student` sees the current day's published arrangement. This is the highest-traffic page in the app. |

The term "Primary Administrator" is a hard rule. **Never use "super admin" in user-facing text.**

## 3. The one job the app must never get wrong

> Publish the correct arrangement, on time, to every teacher, every school day.

Everything else — animations, video players, marketing pages — is secondary. A single wrong substitution is a real teacher walking to a real classroom with 40 real students and no one there. This is why we test the arrangement engine harder than anything else in the codebase.

## 4. Non-negotiables (hard rules)

These are not preferences. Violating any of them is a bug, regardless of how nice the code looks.

1. **Correctness of arrangements is paramount.** No feature ships if it can produce an incorrect period assignment. The engine has explicit rules (see `ARRANGEMENT_ENGINE.md` in Phase 2) and every rule has a test.
2. **Senior classes (XI, XII) are covered by PGT teachers only.** TGT/PRT teachers must never appear as substitutes for XI/XII. Hard-gated in `src/lib/generator.ts`.
3. **Saturday XII-A CCA (P7, P8)** goes to Harpreet by default, then a curated Saturday CCA pool (S. Ekta Kapoor, Shubha, Ruma Das, Preeti Sharma, Shamsheer, Ms. Kritika Thakur, Mr. Abhishek Sharma, Mr. Anshul Sharma, Harish) — never blank.
4. **11-C practical, when Vijay Varma is absent → Anjali Varma.** Explicit rule; do not "improve" it away.
5. **Ms. Bharti Pandey has a leg disability.** Prefer ground-floor rooms. Never assign G13.
6. **The Student page must load on the slowest phone in the school** — 3G, budget Android, cracked screen. No hydration blocking, no unnecessary auth checks, no auth-gated data on that route.
7. **Roles live only in `public.user_roles`.** Never on `profiles`. Never in localStorage. Enforced by `has_role()` security-definer function.
8. **Row-Level Security is on for every public-schema table** with explicit `GRANT`s. A migration that creates a table without both is a bug and must be reverted.
9. **Never say "Supabase" to the user.** Say "Lovable Cloud" or "the backend." Internal docs may name it.
10. **Design tokens only.** No hardcoded hex/`text-white`/`bg-black` in components. Every color goes through `index.css` semantic tokens.
11. **The published arrangement's `uploaded_by` name is sacred.** When the Primary Administrator edits a draft, the sheet still shows the original teacher as the uploader. The Primary Administrator's edit is tracked separately in `last_edited_by`. This is a feature, not an oversight.
12. **Access-request cooldown is 2 minutes** (enforced server-side in `request_admin_access`). Do not lower it client-side to "feel snappy."
13. **App version cache-busts on every deploy** via `public/app-version.json`. Returning users must not run stale code.

## 5. Glossary (real terms used in the code and by the school)

| Term | Meaning |
|------|---------|
| **Arrangement** | The daily sheet listing which teacher covers which period for which absent teacher. |
| **Period** | A single teaching slot. Currently 8 per day. |
| **CCA** | Co-Curricular Activity — the P7/P8 slot on Saturday for senior classes. Special rules apply. |
| **CLA** | Class Library / free / unassigned period. Handled specially — see engine doc. |
| **PGT / TGT / PRT** | Post-Graduate Teacher / Trained Graduate Teacher / Primary Teacher. Determines which classes they may cover. |
| **Draft** | An unpublished edited copy of a published arrangement. Only the Primary Administrator can open, edit, and publish drafts. |
| **Weekly Sub Count** | Running count per teacher per week of substitution periods taken. Used to balance load fairly. Resettable per-teacher or per-week. |
| **Run** | The structured `arrangement_runs` row backing an arrangement — the machine-readable form used for edits and re-exports. |
| **Timetable Version** | A snapshot of the school's timetable. Exactly one is active; others are archived. Editing the active version is done through an explicit version swap, not in place. |

## 6. What is *out* of scope right now

Documenting scope boundaries is how we stop scope creep in future prompts.

- **Multi-school tenancy.** The DB is single-tenant. A future roadmap item (see PRODUCT_ROADMAP.md in Phase 5), not a today feature.
- **Native mobile apps.** PWA + Web App Badging API is the current mobile story.
- **Parent-facing surfaces.** Only teachers and admins today.
- **AI auto-generation without human review.** AI can *assist* generation; a human always publishes.
- **Email notifications.** Deliberately not built — badge + realtime is the mobile story.
- **Payments / any commercial surface.** This is a school utility.

## 7. Success metrics

We do not have analytics wired yet (see CONNECTOR_RECOMMENDATIONS.md, Phase 5). Until we do, "success" is measured by:

1. Zero incorrect substitutions in the published sheet for the week.
2. Every teacher who opens `/student` sees today's sheet within 2 seconds on 4G.
3. The Primary Administrator can go from "Teacher X reported absent" to "sheet published" in under 3 minutes.

## 8. Ownership

| Area | Owner |
|------|-------|
| Product vision & school-side coordination | Nikunj Kumar |
| Engineering & platform | Vivek Bahadur Thapa |
| Backend infrastructure | Lovable Cloud (managed) |
| Hosting | Firebase Hosting (`kvsarrango.web.app`) |
| Deployment automation | GitHub Actions (`.github/workflows/firebase-deploy.yml`) |

## 9. Related documents

- Engineering rules and decision authority: [ENGINEERING_CONSTITUTION.md](./ENGINEERING_CONSTITUTION.md)
- How the pieces fit together: [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md)
- How we write code: [CODING_STANDARDS.md](./CODING_STANDARDS.md)
