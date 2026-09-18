# AGENTS.md — Read this before changing anything

Any AI coding assistant working on this repository must read this file first.
It is intentionally short. The long versions are linked at the bottom.

Compatible with: Cursor (`.cursorrules`), Claude Code (`CLAUDE.md`),
Google Antigravity, Bolt, Windsurf, Copilot, Continue, Aider. If your tool
reads a different filename, symlink or copy this file to that name.

---

## What this product is

**KVS ARRANGO** is the official substitute-teacher arrangement system for a
Kendriya Vidyalaya school. Real teachers open it every morning to find out
which classes they are covering that day. Production URL:
**https://kvsarrango.web.app**

This is not a demo. A wrong arrangement means a class of children sits
unsupervised. Treat every change as production change.

---

## Hard rules — never break these

1. **Never break the arrangement engine.** `src/lib/generator.ts` encodes real
   school policy. Run `npm test` after ANY change to it. If tests fail, stop.
2. **Arrangement policy (must stay true):**
   - TGT teachers may cover classes **VI–X only**. PGT teachers may cover **VI–XII**.
     Senior classes (XI/XII) are PGT-gated.
   - Weekly substitution cap is **36 periods, Monday–Saturday**, per teacher.
   - Lunch falls **between periods 4 and 5**. P4 and P5 are normal teaching
     periods and MUST be staffed when a teacher is absent.
   - Saturday uses the **CCA pool** for substitute selection.
   - Prefer subject-matched substitutes for XI/XII.
   - Spread daily and weekly load fairly.
3. **Roles live in `public.user_roles`, never on `profiles`.** Checking roles
   from a profile column or from localStorage is a privilege-escalation bug.
   Always go through the `has_role()` / `is_admin()` security-definer functions.
   The top role is called **"Primary Administrator"** in the UI, not "super admin".
4. **Every new table in `public` needs GRANTs in the same migration.** Order:
   `CREATE TABLE` → `GRANT` → `ENABLE ROW LEVEL SECURITY` → `CREATE POLICY`.
   RLS alone is not enough; without GRANTs the app gets a permission error.
5. **Never edit these files** — they are generated:
   `src/integrations/supabase/client.ts`, `src/integrations/supabase/types.ts`,
   `supabase/config.toml` project-level settings.
6. **Never touch these schemas:** `auth`, `storage`, `realtime`,
   `supabase_functions`, `vault`. No triggers on them either.
7. **Migrations are append-only.** Never edit a file in `supabase/migrations/`.
   Any change is a NEW migration file.
8. **No branding leaks.** The product is branded only as
   **KVS Arrango / Arrango AI / Arrango Crew**. Do not put the name of any AI
   builder tool into user-facing UI, the manifest, meta tags, PDFs, share text,
   or presentations. Production domain in all user-facing copy is
   `kvsarrango.web.app`.

---

## Design rules

- All colors, gradients, and shadows are **semantic design tokens** defined in
  `src/index.css` and themed through shadcn variants.
- **Never hardcode** `text-white`, `bg-black`, `bg-[#hex]` in components — it
  breaks theming and dark mode.
- Never sacrifice existing polished UX for a new feature. New work must
  preserve responsiveness, performance, accessibility, and visual consistency.

---

## Definition of "done"

A change is only done when all three are true:
1. It solves the actual problem.
2. It is intuitive for a first-time teacher with no training.
3. It stays reliable after future changes (tests / types cover it).

Before claiming completion, verify: normal flow, edge cases, permissions,
validation, responsiveness, loading states, error handling, and a full
end-to-end journey. If you did not test something, say so plainly.

When you find a bug, find the **root cause** and audit sibling code paths for
the same mistake — fix the category, not the one instance.

---

## Tech stack (do not migrate frameworks)

React 18 · Vite 5 · Tailwind CSS v3 · TypeScript 5 · shadcn/ui · React Router ·
TanStack Query · Supabase (PostgreSQL + Auth + Storage + Deno edge functions) ·
Vitest · Firebase Hosting via GitHub Actions.

## Commands

```bash
npm install          # install
npm run dev          # local dev server
npm test -- --run    # test suite (MUST pass before any commit)
npx tsc -p tsconfig.app.json --noEmit   # typecheck
npm run build        # production build
```

Backend (only possible with admin credentials for the Supabase project):

```bash
supabase link --project-ref <ref>
supabase db push            # apply supabase/migrations/
supabase functions deploy   # deploy supabase/functions/
```

## Deployment

Push to `main` → `.github/workflows/firebase-deploy.yml` runs typecheck, tests,
build, then deploys to Firebase Hosting (`kvsarrango`, live channel).
**If tests or build fail, the deploy is skipped and the live site is untouched.**
Do not add a deploy path that bypasses the test gate.

---

## Where to read more (in this order)

| Read | For |
|---|---|
| `docs/PROJECT_BIBLE.md` | What the product is and who uses it |
| `docs/ARRANGEMENT_ENGINE.md` | The scheduling rules in full detail |
| `docs/SYSTEM_ARCHITECTURE.md` | How the pieces fit together |
| `docs/DATABASE_ARCHITECTURE.md` | Schema, RLS model, resolvers |
| `docs/adr/` (ADR-001 → ADR-019) | Why each decision was made |
| `docs/ENGINEERING_CONSTITUTION.md` | Coding standards and review bar |
| `docs/QA_STANDARDS.md` | What QA evidence is expected |
| `docs/KNOWN_LIMITATIONS.md` | Accepted gaps — don't "fix" these blindly |
| `docs/PORTABILITY_HANDOVER.md` | Moving the backend to a self-owned project |
| `docs/MIGRATION_CHECKLIST.md` | A-to-Z backend takeover checklist (own the DB + keys) |
| `docs/SECURITY.md` | Threat model and access control |

---

## Reporting format expected by the owner

End every task with a short structured report:
scope · scenarios tested · bugs found · bugs fixed · files modified ·
edge cases verified · regression testing done · known limitations.
State plainly anything you did not test. Create evidence, not confidence.
