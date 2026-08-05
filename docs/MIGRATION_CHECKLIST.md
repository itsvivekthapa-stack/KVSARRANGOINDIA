---
Status: Living document
Owner: KVS ARRANGO Engineering
Purpose: Take full ownership of the backend so ANY AI coding tool can change
         both frontend and backend, with no dependency on the current builder.
---

# Backend takeover checklist — A to Z

Follow this once. At the end you own the database, the dashboard, the keys, and
the deploy path. After that, Cursor / Replit / Antigravity / Claude Code /
Copilot — any of them — can change **frontend AND backend** with no special
access from anyone.

Time needed: about 45–60 minutes. Nothing here touches the live site until
Step 8, so you can do Steps 1–7 safely today.

---

## 0. What you already own (nothing to do)

- Whole frontend — `src/`
- Whole database schema — `supabase/migrations/` (46 SQL files, applied in order)
- All backend logic — `supabase/functions/` (35 Deno/TypeScript functions)
- Deploy pipeline — `.github/workflows/firebase-deploy.yml`
- House rules for any AI tool — `AGENTS.md` (+ `CLAUDE.md`, `.cursorrules`, `.windsurfrules`)

The only thing you do **not** own today is the admin credential for the current
managed database. That is exactly what Steps 1–8 fix.

---

## 1. Create your own database project

1. Sign up at `supabase.com` with **your own** email (or your school's).
2. Create a project. Region: closest to India (`ap-south-1` / Singapore).
3. **Write down and keep safe:**
   - Database password (shown once)
   - Project ref (looks like `abcdefghijklmnop`)
   - Project URL: `https://<ref>.supabase.co`
   - `anon` / publishable key
   - `service_role` key (secret — never put in frontend code)

> You now have a dashboard login. This is the thing you were missing.

## 2. Install the CLI (once, on any laptop)

```bash
npm install -g supabase
supabase login
```

## 3. Enable the required extensions

Dashboard → Database → Extensions → enable:
`ltree`, `pg_trgm`, `btree_gist`, `pg_cron`, `pgcrypto`

## 4. Rebuild the entire schema from the repo

```bash
git clone <your-repo-url>
cd <repo>
supabase link --project-ref <YOUR_NEW_PROJECT_REF>
supabase db push
```

This replays all 46 migrations in order: schemas, tables, enums, indexes,
RLS policies, security-definer resolvers, triggers, partitioned audit tables,
grants. Expected output ends with every migration marked applied.

CI already proves this works — see `.github/workflows/verify-migrations.yml`,
which rebuilds the schema from empty on a throwaway Postgres on every push.

## 5. Deploy all backend functions

```bash
supabase functions deploy
```

## 6. Set backend secrets (your keys now)

Dashboard → Project Settings → Edge Functions → Secrets:

| Secret | Value |
|---|---|
| `AI_BASE_URL` | your provider's OpenAI-compatible base, e.g. `https://api.openai.com/v1` or `https://generativelanguage.googleapis.com/v1beta/openai` |
| `AI_API_KEY` | your own OpenAI / Google AI / OpenRouter key |
| `AI_MODEL` | e.g. `gpt-4.1-mini` or `gemini-2.5-flash` |
| `TIMETABLE_AI_MODEL` | optional — stronger model for timetable reading |

No code edit is needed: `supabase/functions/_shared/ai-provider.ts` reads these
and switches provider automatically. If they are unset, it falls back to the
platform gateway, so nothing breaks mid-migration.

## 7. Create the first admin, then move data

1. Sign in to the app once against the new backend (Step 8 local test) so
   `auth.users` + `profiles` exist.
2. In the new project's SQL editor, grant yourself the top role:
   ```sql
   insert into public.user_roles (user_id, role)
   values ('<your-auth-user-id>', 'super_admin');
   ```
3. Old data: current builder → Cloud → Advanced settings → Export data →
   download → restore with `psql` or the SQL editor. Restore reference/master
   data first, then teacher/timetable rows, then arrangements.
   (Or simply re-upload the current timetable — often faster and cleaner.)

## 8. Point the app at your backend

Edit `.env`:

```
VITE_SUPABASE_PROJECT_ID="<new-ref>"
VITE_SUPABASE_URL="https://<new-ref>.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="<new-anon-key>"
```

Test locally first:

```bash
npm install
npm run dev
```

Then update the same three values in
**GitHub → Settings → Secrets and variables → Actions** so the Firebase deploy
builds against your backend.

## 9. Verify before cutting over (all ten must pass)

- [ ] Sign up + sign in (email/password and Google)
- [ ] Primary Administrator role works; pending-approval flow works
- [ ] Timetable upload + Arrango AI parse
- [ ] Generate a draft arrangement; `npm test -- --run` passes
- [ ] Duty exemptions and attendance both respected
- [ ] Publish an arrangement; weekly sub ledger increments
- [ ] Student page shows the published sheet
- [ ] PDF export renders
- [ ] Realtime updates on the arrangements page
- [ ] A non-admin account **cannot** read admin-only tables (RLS check)

## 10. Cut over

Push to `main`. GitHub Actions type-checks, tests, builds, deploys to
`kvsarrango.web.app`. Keep the old backend alive, untouched, for two weeks as
a rollback (mirrors the shadow-mode discipline in ADR-015).

---

## After this: switching AI tools is a 3-minute job

```bash
git clone <your-repo-url> && cd <repo> && npm install
```

Then tell the new tool: **"Read `AGENTS.md` first."**

It can now do everything:

| Job | Command it uses |
|---|---|
| Frontend changes | edit `src/`, `npm run dev` |
| New table / policy | new file in `supabase/migrations/`, then `supabase db push` |
| Backend logic | edit `supabase/functions/`, then `supabase functions deploy` |
| Tests | `npm test -- --run` |
| Deploy | `git push` (GitHub Actions → Firebase) |

Give the new tool: the repo URL, your Supabase login (or the CLI already
linked), and the GitHub Actions secrets. That is the complete handover — no ZIP
files, no lock-in, no missing piece.
