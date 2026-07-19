---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# DEPLOYMENT

> How KVS ARRANGO reaches production. This supersedes the pre-Phase-4 `DEPLOY.md` at the repo root, which should be linked back to this file on the next cleanup pass.

## 1. Environments

| Environment | Host | Trigger | Audience |
|-------------|------|---------|----------|
| Lovable preview | `id-preview--<uuid>.lovable.app` | Live during editor sessions | Owner + reviewers |
| Lovable published | `kvsarrango.lovable.app` | `preview_ui--publish` (manual) | Public, Lovable-managed |
| Production | `kvsarrango.web.app` (+ any custom domain wired later) | `git push` to `main` (via Lovable ↔ GitHub sync) | Teachers, national rollout target |

Production is the source of truth. Lovable published is a redundant public URL — leave it, but marketing links point at `kvsarrango.web.app`.

## 2. Frontend vs backend deploy behaviour

- **Frontend** (React/Vite/CSS): needs a build. Ships via GitHub Actions → Firebase Hosting on every `main` push. ~2 minutes cold.
- **Backend** (Supabase migrations, RPCs, edge functions, storage policies): deploys immediately when applied via Lovable's Supabase tools. There is no CI step for backend — the tools are the pipeline. Consequence: schema changes go live before the client that consumes them if you don't sequence carefully. See §6.
- **Lovable-published URL** (`kvsarrango.lovable.app`) requires an explicit "Update" click in the publish dialog — the CI path does not update it.

## 3. Production pipeline (frontend)

```
Edit in Lovable
      ↓  auto-sync via Lovable ↔ GitHub
GitHub repository (main branch)
      ↓  auto-triggers .github/workflows/firebase-deploy.yml
GitHub Actions runner
   • npm ci
   • bump public/app-version.json
   • tsc --noEmit
   • npm run build
   • verify dist/ artifacts
      ↓  only on success
Firebase Hosting (kvsarrango, live channel)
      ↓
https://kvsarrango.web.app
```

Full workflow reference: [CI_CD.md](./CI_CD.md). GitHub-side integration mechanics: [GITHUB_WORKFLOW.md](./GITHUB_WORKFLOW.md).

## 4. Hosting configuration (`firebase.json`)

The rules `firebase.json` enforces at the edge:

- **SPA rewrites** — every unknown path serves `/index.html`. React Router owns routing.
- **Immutable long-cache** on hashed assets (`/assets/**`, `js|css|woff2|woff|ttf|otf`): `max-age=31536000, immutable`.
- **Never cache** `/index.html` and `/app-version.json`: `no-cache, no-store, must-revalidate`. This is what makes the version watcher (§5) reliable.
- **Short cache** on raster/vector images: `max-age=3600, must-revalidate` — lets us swap illustrations without a rebuild.
- **Explicit content-types** on `sitemap.xml`, `robots.txt`, `manifest.webmanifest`.

No security headers today. **Documented as SECURITY §Finding S5**, to be added before public launch.

## 5. Version watcher (returning-user cache-bust)

`src/lib/appVersion.ts` polls `/app-version.json` and hard-reloads once when it detects a new version. CI writes the version as `<YYYY.MM.DD>-<sha7>` on every deploy. Behaviour:

- Skipped on `localhost`, `id-preview--*`, `preview--*`, `*.lovableproject.com` — so editor sessions never self-reload.
- Runs at load + `visibilitychange:visible` + `focus`. Session-guarded via `sessionStorage["kvs-arrango:last-seen-version"]` so a stuck user never enters a reload loop.
- **Known quirk (PERFORMANCE_GUIDE §Finding P2):** `APP_VERSION` in the source is a hand-maintained string. Fix by wiring a Vite `define` from CI. Until then, expect one extra reload for the first new-tab visitor per deploy.

## 6. Deploy sequencing (schema-safe releases)

Because backend applies immediately and frontend takes ~2 minutes:

- **Additive backend changes first** (new column, new RPC, new policy). Old client keeps working.
- **Then push frontend** that uses them.
- **Never** ship a migration that drops a column the currently-deployed frontend reads. If a rename is unavoidable, run the two-phase migration: add new → dual-write → cutover client → drop old.
- Feature flags aren't available today; use nullable-column adoption as a soft flag.

## 7. Rollback

**Frontend:**
- Revert the offending commit in Lovable → auto-sync to GitHub → CI redeploys within ~2 minutes.
- Or in a true P0, use Firebase Console → Hosting → Release history → "Rollback" to the previous release. Instantaneous, bypasses CI.

**Backend:**
- No automatic rollback for migrations. Write and apply a corrective migration.
- For RPC bodies, `CREATE OR REPLACE FUNCTION ...` with the previous body.
- For edge functions, redeploy the previous version from git.

Both paths belong in the QA report of the fixing turn.

## 8. Custom domains

Not yet connected. The path:

1. Firebase Hosting → Add custom domain → `kvsarrango.<domain>`.
2. Verify DNS (TXT record) and add A/AAAA records Firebase provides.
3. Wait for the automatic SSL provisioning.
4. Update `SEO metadata` and `sitemap.xml` canonical URLs to the new domain.
5. Add the new origin to any edge-function CORS allow-list (see SECURITY §Finding S4).

The Lovable-published URL can also carry a custom domain independently; either path works. Do not mix them — pick one canonical host for search engines.

## 9. Post-deploy verification (per release)

Manual, ~2 minutes. See QA_STANDARDS §6 for the full contract; the deploy-day short version:

- [ ] `https://kvsarrango.web.app/` renders — hero + nav + footer marquee.
- [ ] `/student` loads today's arrangement (or the correct empty state).
- [ ] `/auth` sign-in works with a known account.
- [ ] `app-version.json` served with `no-cache` and the fresh version string.
- [ ] Firebase Hosting release list shows the new release as "Live".

## 10. Known operational limitations

- **Zero-downtime deploys are not guaranteed for schema changes** — the ~2 minute frontend window creates a race if the migration is not additive. See §6.
- **No blue/green.** Firebase Hosting rollbacks are fast but not automatic. Acceptable for internal-tool scale.
- **No staging environment.** Preview links from the CI job's `pull_request` variant would give one; not wired today. Escalated to TECH_DEBT.

## 11. Cross-references

- Workflow file, secrets, cache-buster mechanics: [CI_CD.md](./CI_CD.md)
- Lovable ↔ GitHub sync semantics: [GITHUB_WORKFLOW.md](./GITHUB_WORKFLOW.md)
- Cache headers rationale (perf side): [PERFORMANCE_GUIDE.md](./PERFORMANCE_GUIDE.md) §2
- Security headers gap: [SECURITY.md](./SECURITY.md) §9
