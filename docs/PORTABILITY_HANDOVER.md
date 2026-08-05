---
Status: Living document
Owner: KVS ARRANGO Engineering
---

# Portability & Handover — moving KVS ARRANGO to another AI coding tool

This document explains exactly what you own, what is portable, and the two
supported paths for continuing development in a different tool (Cursor,
Windsurf, Claude Code, VS Code + Copilot, Bolt, Replit — any of them).

> **Doing the takeover now?** Follow `docs/MIGRATION_CHECKLIST.md` — the same
> content as Path B below, but as a tickable, command-by-command checklist.

Nothing in this project is locked in. The database, backend logic, and
frontend are all plain, standard, open technology.

---

## 1. What you already own (all inside the GitHub repository)

| Asset | Location in repo | What it is |
|---|---|---|
| Full database schema | `supabase/migrations/` (46 `.sql` files) | Every table, enum, index, RLS policy, function, trigger, partition, and grant. Applying these in order recreates the entire database from empty. |
| All backend logic | `supabase/functions/` (35 functions) | Deno/TypeScript edge functions: session lifecycle, ingestion, arrangement engine, exports, shadow mode, AI assist. |
| Backend config | `supabase/config.toml` | Function-level settings (JWT verification etc.). |
| Entire frontend | `src/` | React 18 + Vite 5 + Tailwind + TypeScript. Zero proprietary runtime. |
| Deployment pipeline | `.github/workflows/firebase-deploy.yml` | GitHub Actions → Firebase Hosting (`kvsarrango.web.app`). Already independent of any AI tool. |
| Public backend config | `.env` | Project URL, project ref, and **publishable** (anon) key. These are browser-safe by design. |
| Docs, ADRs, design specs | `docs/` | Architecture decisions ADR-001 … ADR-019, DB logical + physical design, runbooks. |

**Anything an AI tool needs to understand and continue this project is in the repo.**

---

## 2. What is NOT transferable

The current backend is a **managed** backend provisioned by the build platform.
That means:

- There is **no dashboard login** for it that can be handed to you or anyone else.
- The **service-role key** and the **database password** are not retrievable —
  not by you, not by the assistant. They are held by the platform.
- Therefore another tool **cannot run new migrations or deploy edge functions**
  against this specific backend, because those operations need admin credentials.

This is the only real constraint. Everything else is portable.

---

## 3. Path A — Keep the same live backend, just change the editor

Best if you want to keep working on UI/frontend elsewhere while the current
backend keeps serving real school data with zero downtime.

```bash
git clone <your-repo-url>
cd <repo>
bun install        # or: npm install
bun dev            # or: npm run dev
```

The `.env` already in the repo points the app at the live backend using the
publishable key. Result:

- ✅ Frontend runs immediately
- ✅ All reads/writes work against the real, live database
- ✅ Auth (email/password, Google) works
- ✅ Existing edge functions keep working (they are already deployed)
- ❌ You cannot create **new** DB tables/migrations from that tool
- ❌ You cannot deploy **new/edited** edge functions from that tool

So: fine for frontend work, not enough for backend work.

---

## 4. Path B — Full ownership (do this if you are permanently switching)

This gives you the dashboard, the service-role key, the DB password, and
complete independence. Roughly 30–60 minutes of work, one time.

### Step 1 — Create your own Supabase project
1. Sign up at `supabase.com` with your own account.
2. Create a new project. Save the database password it gives you.
3. Note the **Project URL**, **anon/publishable key**, and **project ref**.

### Step 2 — Recreate the schema (46 migrations)
Install the CLI once, then link and push:

```bash
npm install -g supabase
supabase login
supabase link --project-ref <YOUR_NEW_PROJECT_REF>
supabase db push          # applies everything in supabase/migrations in order
```

Because the migrations are ordinary PostgreSQL, this reproduces the schema
exactly: schemas, RLS policies, security-definer resolvers, triggers,
partitioned audit tables, grants.

> If `db push` complains that extensions are missing, enable `ltree`,
> `pg_trgm`, `btree_gist`, and `pg_cron` in the new project first
> (Database → Extensions), then re-run.

### Step 3 — Deploy the 35 edge functions

```bash
supabase functions deploy        # deploys everything in supabase/functions
```

Then set the secrets those functions need (Project Settings → Edge Functions →
Secrets). At minimum, the AI-using functions need an LLM API key — in the new
project this becomes **your own** provider key (e.g. an OpenAI or Google AI
key), set as the env var the function reads.

Functions currently relying on the platform AI gateway
(`arrango-ai-assist`, `parse-timetable-ai`) need their base URL + header
changed to your chosen provider. That is a small, contained edit in
`supabase/functions/_shared/ai-gateway.ts` plus those two functions.

### Step 4 — Move the data
1. In the current build tool: **Cloud → Advanced settings → Export data**.
2. Wait for the export, download it.
3. Restore into the new project with `psql` or the Supabase SQL editor.

Order matters: restore `auth.users` related profile rows after auth users
exist, or re-invite admins fresh and let `handle_new_user()` build profiles.

### Step 5 — Repoint the app
Edit `.env`:

```
VITE_SUPABASE_PROJECT_ID="<new-project-ref>"
VITE_SUPABASE_URL="https://<new-project-ref>.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="<new-anon-key>"
```

Also update the same three values in **GitHub → Settings → Secrets and
variables → Actions**, so the Firebase deploy workflow builds against the new
backend.

### Step 6 — Verify before switching for real
Run through this list on the new backend:

- [ ] Sign up + sign in (email/password and Google)
- [ ] Primary Administrator role assigned correctly
- [ ] Pending-approval flow works
- [ ] Timetable upload + Arrango AI parse
- [ ] Generate a draft arrangement
- [ ] Publish an arrangement, check weekly sub ledger increments
- [ ] Student page shows the published sheet
- [ ] PDF export renders
- [ ] Realtime updates on the arrangements page
- [ ] RLS: a non-admin account cannot read admin-only tables

Only cut over `kvsarrango.web.app` after all ten pass.

---

## 5. Will another AI tool actually be able to work on this?

Yes. Reasons:

- **Standard stack.** React 18, Vite 5, Tailwind v3, TypeScript 5, PostgreSQL,
  Deno edge functions. No proprietary framework anywhere.
- **Schema as code.** The 46 migration files are the source of truth, so any
  tool can read the current shape of the database from the repo alone.
- **Documented decisions.** `docs/adr/` (ADR-001 → ADR-019) explains *why*
  things are built the way they are — the arrangement engine rules, tenant
  isolation contract, session lifecycle, ingestion contract. Point the new tool
  at `docs/PROJECT_BIBLE.md` and `docs/SYSTEM_ARCHITECTURE.md` first.
- **Tests exist.** `npm test` runs the generator test suite, so a new tool can
  verify it hasn't broken the arrangement logic.
- **Deployment is already tool-independent.** GitHub Actions builds and deploys
  to Firebase Hosting. No AI tool is in that path.

What the new tool will *not* have automatically:
- Project memory / house rules → paste `mem://` content or the Core rules from
  `docs/ENGINEERING_CONSTITUTION.md` into its instructions file
  (`.cursorrules`, `CLAUDE.md`, etc.).
- One-click migration approval UI → it will use `supabase db push` instead.

---

## 6. Recommended sequencing (lowest risk)

1. Do **Path B steps 1–3** into a brand-new Supabase project while the live site
   keeps running untouched.
2. Point a **local dev copy** at the new backend and run the Step 6 checklist.
3. Only when green, export/import production data and swap the GitHub secrets.
4. Keep the old backend alive, read-only, for two weeks as a rollback.

This mirrors the shadow-mode discipline in ADR-015 — verify in parallel, cut
over once, keep a rollback window.
