# PROMPT FOR ANTIGRAVITY — copy everything below this line and paste it to Antigravity

---

You are taking over the KVS ARRANGO repository. It is a production substitute-teacher
arrangement system for a Kendriya Vidyalaya school (live at https://kvsarrango.web.app).
Your job: stand up the ENTIRE backend on a school-owned **Supabase** project (database,
auth, storage, edge functions), wire the frontend to it, verify every feature works
end-to-end, and deploy — with **zero dependency on Lovable Cloud** (the owner has no
Lovable Pro plan, so Lovable Cloud is unavailable).

## FIRST: read these files before touching anything

1. `AGENTS.md` — the single source of truth. Its hard rules are non-negotiable.
2. `docs/ARRANGO_BRIDGE.md` — the one-command backend takeover this repo already ships.
3. `docs/MIGRATION_CHECKLIST.md` — the same takeover as a tickable A-to-Z list.
4. `docs/DATABASE_ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/ARRANGEMENT_ENGINE.md`.
5. `docs/KNOWN_LIMITATIONS.md` — accepted gaps; do NOT "fix" these.

## DO NOT CHANGE

- **No UI, illustration, color, font, or layout changes.** The frontend is finished and
  QA-approved. Do not touch `src/pages`, `src/components`, `src/index.css`, assets, or
  illustrations except where strictly needed to point the app at the new backend.
- Never edit generated files: `src/integrations/supabase/client.ts`,
  `src/integrations/supabase/types.ts`, `src/integrations/supabase/previewAuthStorage.ts`,
  `supabase/config.toml`.
- Never break `src/lib/generator.ts` — run `npm test -- --run` after ANY backend change.
- Migrations in `supabase/migrations/` are append-only — apply them, never edit them.
- Roles live only in `public.user_roles`, read via `has_role()`/`is_admin()`. The top role
  displays as "Primary Administrator" in the UI.
- No Lovable branding anywhere user-facing. Brand is KVS Arrango / Arrango AI / Arrango Crew.
  Production domain is `kvsarrango.web.app`.

## STEP-BY-STEP (A to Z)

### 1. Create the school-owned Supabase project
- Sign up at supabase.com, create a project, region `ap-south-1` (Mumbai) or Singapore.
- Save: project ref, database password, anon/publishable key, service_role key.
- Enable Email + Google auth providers; add `https://kvsarrango.web.app` and
  `http://localhost:8080` to Site URL / redirect allow-list.

### 2. Run the Arrango Bridge (already in the repo)
```bash
npm i -g supabase && supabase login
ARRANGO_PROJECT_REF=<ref> ARRANGO_DB_PASSWORD='<pw>' ARRANGO_ANON_KEY='<anon-key>' \
  bash scripts/arrango-bridge-setup.sh
```
This links the repo, enables extensions, replays all migrations in `supabase/migrations/`
(tables, enums, indexes, RLS, security-definer functions, triggers, GRANTs), deploys every
edge function in `supabase/functions/`, writes `.env.production.local`, health-checks, and
runs typecheck + tests + build. It is idempotent — re-run freely.
For AI features (timetable parsing, Arrango AI assist) also pass `AI_BASE_URL`,
`AI_API_KEY`, `AI_MODEL` (e.g. Google Gemini OpenAI-compatible endpoint) — otherwise
`supabase/functions/_shared/ai-provider.ts` falls back to a gateway that will NOT exist
outside Lovable, so set these.

### 3. Point the frontend at the new backend
Update `.env` (and `.env.production.local`):
```
VITE_SUPABASE_PROJECT_ID="<new-ref>"
VITE_SUPABASE_URL="https://<new-ref>.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="<new-anon-key>"
```
Then in **GitHub → Settings → Secrets and variables → Actions**, set the same three names
(`VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) — the
Firebase deploy workflow builds against these.

### 4. Illustrations MUST work — run the asset sync
`public/media` is git-ignored. Before every build run:
```bash
ASSET_HOST=https://project--11377c13-da51-44b3-868b-7f6d8fc98b53-dev.lovable.app \
  node scripts/sync-assets.mjs
```
This vendors all homepage/auth/admin/student illustrations locally (it validates
content-type and rejects HTML fallbacks). Then `npm run build`. Verify with a browser that
every page shows its images (PM SHRI logo, hero, Student/Administration cards, auth
showcase) with zero broken-image errors. If the ASSET_HOST ever 404s, the pointer files in
`src/assets/*.asset.json` reference the originals — re-host them somewhere stable
(e.g. the Supabase Storage bucket) and update `src/lib/assetUrl.ts` `REMOTE_BASE`.

### 5. Create the first administrator
Sign in once via the app, then in the Supabase SQL editor:
```sql
insert into public.user_roles (user_id, role)
values ('<your-auth-user-id>', 'super_admin');
```

### 6. Load school data
Re-upload the current timetable through the app's Upload page (fastest), or restore an
export. Then verify teachers, duty exemptions, attendance, and arrangements.

### 7. Everything that needs the backend — verify EACH works
- Sign up / sign in (email+password and Google), forgot/reset password
- Pending-approval flow; Primary Administrator role; admin management
- Timetable upload + Arrango AI parse (`parse-timetable-ai`)
- Arrangement draft generate (`arrangement-draft-generate`) — TGT VI–X only, PGT VI–XII,
  36-period Mon–Sat cap, lunch between P4/P5, Saturday CCA pool, subject match for XI/XII
- Duty exemptions and attendance respected; publish increments the weekly ledger
- Student page shows published sheet; PDF export renders (`arrangement-export`)
- Realtime updates on the arrangements page
- Notifications, ingestion pipeline, session rollover, shadow-mode, system jobs, healthz
- RLS: a non-admin account must NOT read admin-only tables
- No loading animation on homepage (it was removed — keep it that way)
- `npm test -- --run` and `npx tsc -p tsconfig.app.json --noEmit` both green

### 8. Deploy
Push to `main`. `.github/workflows/firebase-deploy.yml` type-checks, tests, builds, deploys
to Firebase Hosting (project `kvsarrango`, live channel). If tests/build fail, deploy is
skipped — never bypass that gate. Ensure the `FIREBASE_SERVICE_ACCOUNT_KVSARRANGO` secret
exists in GitHub.

### 9. Report
End with the owner's report format: scope · scenarios tested · bugs found · bugs fixed ·
files modified · edge cases verified · regression testing · known limitations. State
plainly what you did not test.

---

## WHAT THE OWNER (Vivek) MUST DO — his side of the A-to-Z

1. Create the Supabase project (step 1 above) and hand Antigravity the ref, DB password,
   anon key (service_role key only if it asks for CLI linking — it doesn't need it in code).
2. Have a Google AI (or OpenAI) API key ready for the AI features.
3. In GitHub repo secrets, set the three `VITE_SUPABASE_*` values + confirm
   `FIREBASE_SERVICE_ACCOUNT_KVSARRANGO` exists.
4. Download this repo as ZIP (or give Antigravity the GitHub repo URL) and paste this whole
   prompt.
5. After Antigravity finishes: sign in once, run the `super_admin` insert (step 5),
   re-upload the timetable, walk the verification list (step 7) on https://kvsarrango.web.app.
