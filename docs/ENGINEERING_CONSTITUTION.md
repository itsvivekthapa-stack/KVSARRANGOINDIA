---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ENGINEERING CONSTITUTION

> The rules of the road. Hard rules are non-negotiable. Soft rules are the default and require a written reason to break.

## Part I — Hard rules

Breaking any of these is a bug. There is no "but it works" defense.

### H1. Correctness over cleverness
The arrangement engine (`src/lib/generator.ts`) is the heart of the product. Every change ships with a test. If you cannot write a test that would have caught the bug you just fixed, you have not finished the fix.

### H2. RLS and GRANTs together, always
Every `CREATE TABLE` in the `public` schema, in the same migration:
1. `CREATE TABLE`
2. `GRANT` to the roles the policies allow (always include `service_role`)
3. `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`
4. `CREATE POLICY`

A migration missing any of the four for a new table is rejected.

### H3. Roles live in `public.user_roles`. Nowhere else.
No role columns on `profiles`. No role flags in localStorage. Every role check goes through the `has_role(uid, role)` security-definer function. This is what stops privilege escalation.

### H4. The published `uploaded_by` is immutable
When the Primary Administrator edits a draft, the arrangement's `uploaded_by` / `uploaded_by_name` **must not change**. Edits are recorded in `last_edited_by`, `last_edited_at`, `edit_count`. Enforced by `publish_arrangement_draft()`.

### H5. Design tokens only
No `text-white`, `bg-black`, `text-gray-400`, or `bg-[#...]` in components. Only semantic tokens defined in `src/index.css` and consumed via Tailwind theme extension. Dark mode, brand refreshes, and per-school theming all depend on this.

### H6. Never say "Supabase" in user-visible text
Use "Lovable Cloud" or "the backend." Internal docs and code comments may use the real name.

### H7. Do not edit auto-generated files
- `src/integrations/supabase/client.ts`
- `src/integrations/supabase/types.ts`
- `.env` (Cloud-managed keys)
- `supabase/config.toml` (project-level settings)

### H8. Do not commit secrets
API keys, service-account JSON, tokens — none of them belong in the repo. All secrets live in Lovable Cloud secret storage and are read at runtime by edge functions or injected at build time by GitHub Actions from repository secrets.

### H9. Every deploy bumps `public/app-version.json`
The GitHub Actions workflow does this automatically. Returning users detect the version change via `initAppVersionWatcher()` and reload once, so no user runs stale JavaScript.

### H10. Student page is public and fast
`/student` must render without an authenticated session, without waiting on admin queries, and without loading admin-only code paths. It is the most-used route in the app.

## Part II — Soft rules (default; needs a written reason to break)

### S1. Prefer editing existing files over creating new ones
If a new component is under 40 lines and used in one place, inline it. Only extract when it is reused or genuinely stands alone.

### S2. Prefer search-replace edits over full rewrites
Full rewrites lose history and hide the actual change. Use `line_replace` in tooling; use targeted diffs in code review.

### S3. Server-side truth beats client-side polish
Cooldowns, permission checks, role changes — all enforced on the server. The client mirrors state for UX; it never *is* state.

### S4. One `<main>` per page, semantic HTML first
Landmarks matter for screen readers and for the maintenance gate's ARIA baseline.

### S5. Prefer shadcn primitives over hand-rolled widgets
They ship with Radix ARIA correctness. A hand-rolled dropdown is almost always the source of the next accessibility bug.

### S6. Mobile-first, then scale up
Every new page is designed at 360×640 first, then 768, then 1440. If it works on the smallest phone, it works everywhere.

### S7. Loading states are part of the feature
A screen that shows nothing while data loads is broken UX, not "fast." Use skeletons, shimmer (`.kvs-shimmer`), or explicit spinners.

### S8. Feature flags are for maintenance windows, not for hiding half-built features
The `MaintenanceGate` component exists for scheduled downtime. Do not repurpose it as an ad-hoc flag system.

### S9. AI features prefer Lovable AI Gateway
No user-provided keys. Google Gemini and OpenAI are available through the gateway. Use `arrango-ai-assist` and `parse-timetable-ai` as the pattern.

### S10. Documentation lives in `/docs`, not in scattered comments
Component-level comments explain *why*. Rules and architecture live in these documents.

## Part III — How we work

### W1. Owner-mode is the default
Every task ends with a structured QA report:
- Scope executed
- Scenarios tested (normal + edge)
- Bugs discovered
- Bugs fixed
- Files modified
- Regression checks run
- Known limitations / assumptions

If something wasn't tested, say so plainly. Never imply coverage that doesn't exist.

### W2. Root-cause, then category
When a bug is found, ask: "What other paths make the same assumption?" Fix the category (routes, fetchers, RLS policies) in the same change — not just the reported instance.

### W3. Verify before claiming done
- Code changes → build + type-check + relevant test.
- UI changes → screenshot in preview.
- Backend changes → hit the RPC/endpoint at least once.
- Auth changes → sign in end-to-end.

"It compiles" is not "it works."

### W4. Discussion first for ambiguous requests, implementation first for narrow ones
Don't ask five clarifying questions when the request is "change the copy to X." Don't silently rebuild the whole page when the request is "make this feel better."

### W5. Break big work down; parallelize independent work
Use subagents for research and multi-file investigation. Do not do everything sequentially in the main context.

### W6. Credit-consciousness
Owner has explicitly asked to be mindful of credit usage. Prefer fewer, denser tool calls. Read multiple files in parallel. Avoid recomputing what is already in the context window.

## Part IV — Decision authority

| Decision type | Who decides |
|---------------|-------------|
| Product scope (what to build) | Nikunj Kumar |
| Engineering approach (how to build it) | Vivek Bahadur Thapa (with agent proposals) |
| Emergency rollback | Anyone with GitHub access — revert the commit; CI will redeploy |
| Adding a hard rule to this document | Vivek Bahadur Thapa, in writing |
| Adding a soft rule | Vivek Bahadur Thapa or agent proposal + owner ack |
| Adding a dependency | Prefer *removing* a dependency; new deps require a written reason |

## Part V — What "production-ready" means

A feature is done when **all** of the following are true:

1. Solves the user's actual problem end-to-end.
2. Intuitive for a first-time teacher with no training.
3. Reliable — passes the QA checklist in W1.
4. Reversible — a rollback of this commit does not corrupt data.
5. Documented if it introduces a new concept, table, or rule.
6. Accessible — keyboard-reachable, screen-reader-labeled, contrast-compliant.
7. Responsive — verified at 360, 768, 1440.
8. Instrumented enough that we would notice if it broke tomorrow (logs, obvious failure modes).

If any of those is missing, the feature is *not done*. It's *demoed*.
