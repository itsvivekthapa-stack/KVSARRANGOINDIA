# Automated Deployment (Lovable → GitHub → Firebase Hosting)

This project ships with a fully automated CI/CD pipeline. After the one-time
setup below, every change you make in Lovable is automatically live on
`https://kvsarrango.web.app` within ~2 minutes. **No terminal. No ZIP. No manual `firebase deploy`.**

---

## The pipeline

```
Edit in Lovable
      ↓  (auto-sync via Lovable ↔ GitHub integration)
GitHub repository (main branch)
      ↓  (auto-triggers .github/workflows/firebase-deploy.yml)
GitHub Actions runner
   • npm ci
   • bump public/app-version.json (busts returning-user cache)
   • TypeScript type-check
   • npm run build   ← if this fails, deploy is skipped + you get an email
   • verify dist/ artifacts
      ↓  (only on success)
Firebase Hosting (project: kvsarrango, channel: live)
      ↓
https://kvsarrango.web.app  ✅ live
```

Your existing `firebase.json` (SPA rewrites, cache headers, immutable asset
policy, no-cache for `index.html` and `app-version.json`) is preserved and
used by the deploy action exactly as-is.

---

## One-time setup (~5 minutes, done once, ever)

### Step 1 — Connect Lovable to GitHub
1. In Lovable, open the **+** menu in the chat input.
2. Click **GitHub → Connect project**.
3. Authorize the Lovable GitHub App and choose the account/org for the repo.
4. Click **Create Repository**. Lovable will push the current codebase (including this workflow).

Sync is now two-way and automatic. You never commit manually.

### Step 2 — Authorize Firebase to deploy from GitHub

Pick **one** of the two options. Both are one-time only.

#### Option A — Terminal (30 seconds, recommended)

On any machine that has the Firebase CLI, run this **once** inside a clone of the repo:

```bash
npm install -g firebase-tools     # skip if already installed
firebase login
firebase init hosting:github
```

The CLI will:
- Ask which GitHub repo → pick the one Lovable created.
- Auto-create a Google Cloud service account with Hosting deploy permission.
- Auto-store its JSON key in your GitHub repo as the secret
  **`FIREBASE_SERVICE_ACCOUNT_KVSARRANGO`** — the exact name this workflow expects.

When it asks about creating a workflow file, **decline** (say `N`) — this repo already has one at `.github/workflows/firebase-deploy.yml`. Only accept the service account setup.

#### Option B — Firebase Console (no terminal)

1. Open Firebase Console → your `kvsarrango` project → ⚙️ **Project Settings → Service accounts → Generate new private key**. A JSON file downloads.
2. Open your GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**.
3. Name: `FIREBASE_SERVICE_ACCOUNT_KVSARRANGO`
   Value: paste the **entire contents** of the JSON file.
4. Save.

### Step 3 — Add build-time environment secrets (also one-time)

In your GitHub repo → **Settings → Secrets and variables → Actions**, add these three (values are already in your local `.env`):

| Secret name                       | Where to copy from            |
|-----------------------------------|-------------------------------|
| `VITE_SUPABASE_PROJECT_ID`        | `.env` in this repo           |
| `VITE_SUPABASE_URL`               | `.env` in this repo           |
| `VITE_SUPABASE_PUBLISHABLE_KEY`   | `.env` in this repo           |

These are **publishable** keys (safe to expose in the browser bundle), but GitHub still needs them at build time so Vite can inline them.

---

## After setup: your entire workflow

1. Edit anything in Lovable.
2. Wait ~2 minutes.
3. Refresh `https://kvsarrango.web.app`. Done.

### What happens on failure

If `npm ci`, the type-check, or `npm run build` fails, **the deploy step never runs** — the current live site stays untouched. GitHub emails you automatically with a link to the failed run. Fix the issue in Lovable, and the next auto-sync retries the pipeline.

### Watching a deploy in real time

Repo → **Actions** tab → click the latest **Build and Deploy to Firebase Hosting** run.

### Manually re-running a deploy

Repo → **Actions → Build and Deploy to Firebase Hosting → Run workflow**. Useful if you rotate a secret and want to redeploy without a code change.

---

## What's automated vs what stays manual

| Task                                | Automated? |
|-------------------------------------|:---------:|
| Push Lovable changes to GitHub      |     ✅    |
| Install dependencies                |     ✅    |
| Type-check                          |     ✅    |
| Production build                    |     ✅    |
| Cache-bust returning users          |     ✅    |
| Deploy to Firebase Hosting          |     ✅    |
| Skip deploy if build fails          |     ✅    |
| Email you on failure                |     ✅    |
| Rotate the Firebase service account | Manual (rare — only if you revoke it) |
| Change Firebase project ID          | Manual (edit `projectId` in the workflow) |

That's it. After Step 1 + Step 2 + Step 3 above, this is a fully hands-free production pipeline.
