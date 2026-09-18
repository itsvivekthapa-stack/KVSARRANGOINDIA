---
Status: Living document
Owner: KVS ARRANGO Engineering
Purpose: Run the whole system — sign-in, arrangements, uploads, exports — on a
         backend the school owns, with zero dependency on the builder platform.
---

# Arrango Bridge

The **Arrango Bridge** is the school-owned backend path. Same repo, same
frontend, same 46 migrations and 35 edge functions — pointed at a Postgres +
Auth project that the school controls, with its own dashboard login.

Once the Bridge is live, nothing in the daily teacher workflow touches the
builder platform: sign-in, timetable ingestion, arrangement generation,
publishing, PDF export and the student view all run on school infrastructure,
deployed to `https://kvsarrango.web.app` by GitHub Actions.

---

## Why this exists

The managed builder backend has no dashboard login and no retrievable
service-role key, so it can be paused or rate-limited outside the school's
control, and no other tool can run migrations against it. The Bridge removes
that single point of dependency.

---

## What a human must do first (about 10 minutes)

1. Create a database project at `supabase.com` with the school's email.
   Region: `ap-south-1` (Mumbai) or Singapore.
2. Keep safe: **project ref**, **database password**, **anon (publishable) key**.
   The anon key is browser-safe; the database password and service-role key
   never go into the repo.
3. Install and log in to the CLI once:
   ```bash
   npm i -g supabase && supabase login
   ```

## Then run the Bridge (one command)

```bash
ARRANGO_PROJECT_REF=<your-ref> \
ARRANGO_DB_PASSWORD='<your-db-password>' \
ARRANGO_ANON_KEY='<your-anon-key>' \
bash scripts/arrango-bridge-setup.sh
```

Optionally add your own AI provider so Arrango AI (timetable reading, assist)
runs without the platform gateway:

```bash
AI_BASE_URL='https://generativelanguage.googleapis.com/v1beta/openai' \
AI_API_KEY='<your key>' \
AI_MODEL='gemini-2.5-flash' \
... same command
```

### What the script does

| Step | Action |
|---|---|
| 1 | Links the repo to your project |
| 2 | Enables `ltree`, `pg_trgm`, `btree_gist`, `pgcrypto`, `pg_cron` |
| 3 | Replays every migration in `supabase/migrations/` — schemas, tables, enums, indexes, RLS policies, security-definer resolvers, triggers, grants |
| 4 | Deploys all edge functions in `supabase/functions/` |
| 5 | Sets AI secrets if provided (`_shared/ai-provider.ts` switches provider automatically) |
| 6 | Writes `.env.production.local` so local and CI builds target your backend |
| 7 | Calls `/functions/v1/healthz` on your project |
| 8 | Type-check → `npm test -- --run` → `npm run build` |

The script is idempotent — safe to re-run.

---

## Remaining human steps after the script

1. **GitHub Actions secrets** (Settings → Secrets and variables → Actions):
   `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_PUBLISHABLE_KEY` — set to your project's values. The
   Firebase deploy workflow reads exactly these three.
2. **Auth providers**: enable Email and Google under Authentication →
   Providers. Add `https://kvsarrango.web.app` (and
   `http://localhost:8080` for dev) to Site URL / redirect allow-list.
3. **First administrator**: sign in once, then in the SQL editor
   ```sql
   insert into public.user_roles (user_id, role)
   values ('<your-auth-user-id>', 'super_admin');
   ```
   Roles live only in `public.user_roles` and are read through
   `has_role()` / `is_admin()` — never from a profile column.
4. **Data**: either export from the old backend and restore reference data →
   teachers/timetable → arrangements, or simply re-upload the current
   timetable (usually faster and cleaner).

---

## Cutover verification (all ten must pass)

- [ ] Sign up + sign in (email/password and Google)
- [ ] Primary Administrator role works; pending-approval flow works
- [ ] Timetable upload + Arrango AI parse
- [ ] Draft arrangement generates; `npm test -- --run` passes
- [ ] Duty exemptions and attendance both respected
- [ ] Publish increments the weekly substitution ledger (cap 36, Mon–Sat)
- [ ] Student page shows the published sheet
- [ ] PDF export renders
- [ ] Realtime updates on the arrangements page
- [ ] A non-admin account **cannot** read admin-only tables (RLS check)

Keep the old backend untouched for two weeks as a rollback, mirroring the
shadow-mode discipline of ADR-015.

---

## Deploying to kvsarrango.web.app

Deployment is only ever `git push` to `main`. GitHub Actions
(`.github/workflows/firebase-deploy.yml`) type-checks, runs the test suite,
builds, and deploys to Firebase Hosting on the live channel. **If tests or the
build fail, the deploy is skipped and the live site stays untouched.** Never add
a deploy path that bypasses that gate.

---

## Related documents

- `docs/MIGRATION_CHECKLIST.md` — the same takeover as a manual, tickable list
- `docs/PORTABILITY_HANDOVER.md` — what is owned and what is portable
- `docs/SYSTEM_ARCHITECTURE.md`, `docs/DATABASE_ARCHITECTURE.md`
