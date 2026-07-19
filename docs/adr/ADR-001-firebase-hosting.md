---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-001 — Firebase Hosting for the static frontend

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)

## Context

KVS ARRANGO is a Vite SPA. Teachers open it from school desktops, personal phones, and shared devices on unreliable networks. We needed a host that is (1) free at our scale, (2) globally cached, (3) supports SPA rewrites, (4) integrates cleanly with a GitHub Actions deploy, and (5) does not require us to run servers.

## Decision

Host the built `dist/` on **Firebase Hosting** at `kvsarrango.web.app`, deployed by GitHub Actions on every push to `main` via `FirebaseExtended/action-hosting-deploy@v0`.

## Consequences

**Good**
- Zero server ops. Immutable asset caching by default.
- Native SPA rewrite (`**` → `/index.html`) with fine-grained header control (`app-version.json` served `no-cache` for our cache-bust story).
- Free tier fits current and near-future traffic (single school → dozens of schools).
- One-command rollback via Firebase channels if needed.

**Bad / neutral**
- Locks the frontend to Google's CDN. Migrating to Cloudflare Pages or Netlify is a workflow rewrite, not a code rewrite — acceptable.
- No server-side rendering. We accept SPA-only because the app is behind auth for admins and the Student page is small enough to hydrate fast.

## Alternatives considered

- **Cloudflare Pages** — comparable CDN, cleaner analytics. Rejected because our deploy pipeline was already wired to Firebase and we did not want a second vendor for one gain.
- **Vercel** — great DX, but adds a paid tier risk once we exceed hobby limits, and its edge functions would duplicate Lovable Cloud edge functions (ADR-002).
- **GitHub Pages** — no SPA rewrites without hacks, no custom headers. Rejected.
