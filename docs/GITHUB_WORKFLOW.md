---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# GITHUB WORKFLOW

> How the Lovable editor, the GitHub repository, and the deploy pipeline stay in sync. This is intentionally short — most of the work is done by Lovable's built-in bidirectional sync. The mechanics teams stumble over are captured here.

## 1. Topology

```
┌───────────────────┐          bidirectional          ┌───────────────────┐
│  Lovable editor   │  ◀───────── auto-sync ────────▶ │  GitHub (main)    │
│  (owner + AI)     │                                 │                   │
└───────────────────┘                                 └────────┬──────────┘
                                                               │  push
                                                               ▼
                                                     ┌───────────────────┐
                                                     │  GitHub Actions   │
                                                     │  firebase-deploy  │
                                                     └────────┬──────────┘
                                                               │  on success
                                                               ▼
                                                     ┌───────────────────┐
                                                     │ Firebase Hosting  │
                                                     │ kvsarrango (live) │
                                                     └───────────────────┘
```

There is no manual `git push` in the normal loop. The owner works in Lovable; Lovable pushes to GitHub; GitHub triggers CI; CI deploys. See [CI_CD.md](./CI_CD.md) and [DEPLOYMENT.md](./DEPLOYMENT.md).

## 2. Branching model

- **`main`** — the only branch that matters. Every commit on `main` is a candidate release.
- Feature branches are supported by Lovable Labs ("GitHub Branch Switching") but not used on this project today. If we adopt them, an ADR is required covering how branches interact with backend changes (which are non-branchable — the database has one state).
- Tags are not used. Releases are identified by the CI-generated `app-version.json` string.

## 3. Commit semantics

- Lovable commits carry the AI-generated summary of the change. Preserve them — they are the closest thing to a changelog we have.
- Human commits (rare) should follow the same tone: imperative subject, one paragraph body if non-trivial, no ticket ids (we don't have a tracker).
- Never rewrite history on `main`. Force-push is a bug.
- Never do stateful git operations (`add`, `commit`, `push`, `rebase`, `stash`, `checkout`) from inside the assistant's shell — git state is managed internally by Lovable. This is a hard rule (see the Engineering Constitution).

## 4. Two-way sync semantics

- **Lovable → GitHub:** edits in the editor commit + push to `main` automatically. Latency is seconds.
- **GitHub → Lovable:** commits made outside Lovable (local IDE, GitHub UI, direct API) pull into the editor automatically. Latency is seconds to a minute.
- Conflicts are extraordinarily rare because there is a single writer (the owner) but they are possible if a local push races the editor. Resolution: the local push wins on GitHub; Lovable re-syncs.

## 5. Repository hygiene rules

- **No secrets in the repo.** `.env` is committed but only carries the three publishable `VITE_*` values. Any additional `.env.*` files are `.gitignore`-worthy — see the root `.gitignore`.
- **No `dist/` or `node_modules/` committed.** Enforced by `.gitignore`.
- **No large binary assets in git.** Illustrations live on the Lovable CDN; only the tiny `.asset.json` pointer is committed. Do not `git add *.png` in `src/assets/`.
- **`firebase.json`, `package.json`, `package-lock.json`, `.github/**` are load-bearing.** Edits go through PR review even for the owner — a bad workflow YAML is a P0.
- **`supabase/functions/**`** is committed. `supabase/migrations/**` is committed. Both survive project reimports.

## 6. Access

- Only the owner's GitHub account is connected to the Lovable workspace (Lovable enforces one-account-per-workspace).
- Collaborators are added on the GitHub side. Their commits will sync back into Lovable normally.
- The Firebase service account is stored in GitHub Actions secrets, scoped to Hosting deploy only. Not visible to org members without secret-read access.

## 7. Common pitfalls

- **Editing `src/integrations/supabase/client.ts` or `types.ts` in GitHub.** Both are auto-generated. Changes get overwritten on the next Lovable sync.
- **Editing `supabase/config.toml`.** Also auto-generated. Do not.
- **Editing `.env` in GitHub to change Supabase keys.** Those values come from Lovable's cloud configuration; edits do not repoint the client.
- **Adding a `public/_redirects` file.** SPA fallback is already handled by `firebase.json` rewrites. Extra redirect files can conflict.
- **Committing a screenshot to the repo.** Put it under `/mnt/documents/` or upload to the CDN; do not bloat git history.

## 8. Import/export

- KVS ARRANGO cannot be re-imported into a fresh Lovable project directly (Lovable's import surface is limited). The codebase can be cloned and self-hosted, but the Lovable ↔ project link would be lost.
- To hand off the repo to another owner, transfer the GitHub repo and re-issue the Firebase service account. Backend (Lovable Cloud / Supabase) is a separate transfer.

## 9. Cross-references

- The workflow itself: [CI_CD.md](./CI_CD.md)
- What actually gets deployed: [DEPLOYMENT.md](./DEPLOYMENT.md)
- Constitution rule about no manual git ops: [ENGINEERING_CONSTITUTION.md](./ENGINEERING_CONSTITUTION.md)
