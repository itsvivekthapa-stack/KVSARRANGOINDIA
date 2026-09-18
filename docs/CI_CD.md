---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# CI / CD

> The continuous-integration and delivery pipeline for KVS ARRANGO. This document supersedes the pre-Phase-4 `CI-CD.md` at the repo root; leave that file in place as a redirect only.

## 1. Pipeline shape

Single GitHub Actions workflow: `.github/workflows/firebase-deploy.yml`.

Triggers:
- `push` to `main` (the auto-sync target from Lovable).
- `workflow_dispatch` (manual re-run from the Actions UI).

Concurrency: `firebase-deploy-${{ github.ref }}` with `cancel-in-progress: true`. A second push to `main` cancels the first mid-flight — the newer commit wins and the old artifact never ships.

Timeout: 15 minutes hard cap. Normal runs complete in ~2 minutes.

## 2. Job: `build_and_deploy`

Runs on `ubuntu-latest`. Steps, in order:

1. **Checkout** (`actions/checkout@v4`).
2. **Setup Node 20** with `cache: npm` — restores `~/.npm` across runs.
3. **`npm ci`** — reproducible install from the lockfile.
4. **Bump `public/app-version.json`** — writes `{"version": "<YYYY.MM.DD>-<sha7>"}`. This is the payload the client's version watcher polls (§3).
5. **Type-check** — `npx tsc -p tsconfig.app.json --noEmit`. Fails the build on any TS error; `continue-on-error: false` is explicit so nobody can weaken it accidentally.
6. **Production build** — `npm run build` (Vite).
7. **Verify build output** — asserts `dist/index.html` exists; copies `app-version.json` into `dist/` if Vite didn't already.
8. **Deploy** — `FirebaseExtended/action-hosting-deploy@v0`, project `kvsarrango`, channel `live`.

Anything before step 8 that fails skips the deploy. The old release stays live.

## 3. The `app-version.json` cache-buster

Why it's a first-class CI concern:

- Firebase Hosting sets `no-cache` on `index.html` and `app-version.json` (see `firebase.json`).
- The bundle URL inside `index.html` is content-hashed by Vite, so the browser will re-download it whenever `index.html` changes.
- Returning users who still hold a stale `index.html` (a lingering service-worker case, aggressive proxy, or PWA install) won't naturally reload. `appVersion.ts` polls `/app-version.json`, sees the CI-written mismatch, and hard-reloads once.
- Version format `<UTC date>-<sha7>` is deliberately human-readable in the DevTools Network panel — useful when diagnosing "which release is this user on?".

## 4. Secrets

Configured in GitHub → Settings → Secrets and variables → Actions:

| Secret | Purpose | Sensitivity |
|--------|---------|-------------|
| `VITE_SUPABASE_URL` | Baked into the bundle at build time | Publishable, low |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Baked into the bundle (anon key) | Publishable, low |
| `VITE_SUPABASE_PROJECT_ID` | Baked into the bundle | Low |
| `FIREBASE_SERVICE_ACCOUNT_KVSARRANGO` | JSON key for a Google Cloud service account scoped to Firebase Hosting deploy | **High** — Hosting-only, but rotate on any GitHub-org membership change |
| `GITHUB_TOKEN` | Auto-provided by Actions; used by the deploy action for PR comment support | Low |

The service-account name embeds the project id (`kvsarrango`) intentionally — makes multi-project setups obvious.

**Rotation:** the Firebase service account should be rotated (a) yearly, (b) on any change to the org's GitHub admin roster, or (c) immediately on suspicion of leak. `firebase init hosting:github` can regenerate it and update the GitHub secret in place.

## 5. What CI does not do (yet)

Recorded so we don't pretend it does:

- No test step (`npm test`). **Finding CI-1 (Medium):** add `npm test -- --run` after type-check and before build. Currently only `generator.test.ts` is meaningful, but even that guards regressions on the highest-value module.
- No Playwright smoke test (mirrors QA_STANDARDS §Finding Q1).
- No `npm audit --production` (mirrors SECURITY §Finding S6).
- No preview deploys on PRs. The `FirebaseExtended/action-hosting-deploy` action supports channel deploys with a preview URL. Add for schema-touching PRs so reviewers can click through before merge.
- No Lighthouse budget check.
- No SBOM generation.

Each is Phase-5 TECH_DEBT.

## 6. Failure modes and playbook

**Type-check fails.** Deploy is skipped, old release stays live. Fix the TS error and push again — CI reruns automatically.

**Build fails silently but exits 0** (rare — Vite is well-behaved). The "Verify build output" step catches empty `dist/` and hard-fails. Do not remove that step.

**Deploy step fails with auth error.** Service account is expired or was rotated externally. Re-run `firebase init hosting:github` and update `FIREBASE_SERVICE_ACCOUNT_KVSARRANGO`.

**Deploy succeeds but users don't see the change.** Version watcher failed to reload — check that `dist/app-version.json` matches the value in `index.html`'s bundle URL. Bump manually and redeploy.

**Concurrent-cancellation drops a fix.** By design — the last commit wins. If two urgent fixes race, batch them into one commit or dispatch the workflow manually with the older SHA.

## 7. Where changes should NOT happen

- Never edit `.env` in CI — the workflow injects the three `VITE_*` secrets via job `env`, which Vite reads at build time. Adding a `.env.production` in the repo would leak the key into git history.
- Never `npm install <pkg>` in the CI YAML. Add to `package.json` locally and commit the lockfile.
- Never change the `channelId` from `live` without opening an ADR. Non-live channels are for staging/preview deploys and have different auth semantics.

## 8. Observability

Today:
- GitHub Actions run history is the deploy log.
- Firebase Hosting Release panel is the runtime log (bytes served, release age).
- No app-level error tracking (Sentry) — recommended in CONNECTOR_RECOMMENDATIONS (Phase 5).

## 9. Cross-references

- End-user deploy semantics: [DEPLOYMENT.md](./DEPLOYMENT.md)
- Lovable ↔ GitHub sync: [GITHUB_WORKFLOW.md](./GITHUB_WORKFLOW.md)
- Secrets policy: [SECURITY.md](./SECURITY.md) §6
