---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# PERFORMANCE GUIDE

> How KVS ARRANGO stays fast on a school laptop and a mid-range Android. Grounded in the actual bundle, hosting config (`firebase.json`), and the perf-adjacent modules (`PremiumVideoPlayer`, `useAppBadgeWatcher`, `appVersion.ts`, `assetUrl.ts`). Numbers here are structural (what the code guarantees), not synthetic Lighthouse claims — see §10 for the measurement plan.

## 1. Performance budgets (targets)

Set now so future changes have something to violate against. All values are **for the public/student surface** on a mid-range Android (Moto G class, 4G):

| Metric | Budget | Why |
|--------|--------|-----|
| Largest Contentful Paint | < 2.5 s | WCAG-adjacent + teacher trust |
| First Input Delay / INP | < 200 ms | Data-heavy schedule pages, must feel snappy |
| Cumulative Layout Shift | < 0.05 | Sheet rows must not jump while loading |
| JS transferred (Home) | < 250 KB gzipped | Home is a landing page, not an app |
| JS transferred (Student) | < 350 KB gzipped | Contains realtime + arrangement sheet |
| JS transferred (Admin route) | < 500 KB gzipped per route | Split per admin page, not one bundle |
| Image transferred (any single hero) | < 80 KB | Enforced via CDN-side transform |

Admin surfaces get a looser budget because they load once per session and users tolerate a longer first paint in exchange for richer editing.

## 2. Bundling & delivery (Vite + Firebase Hosting)

- **Vite 5** with React SWC plugin (`@vitejs/plugin-react-swc`) — SWC is intentional; it's ~2× faster than the Babel plugin for our hot path.
- **Route-based code splitting is expected but not yet audited.** Every admin page under `src/pages/admin/*` should end up in its own chunk via React Router lazy imports. **Finding P1:** the current `App.tsx` imports admin pages eagerly. Splitting them cuts the shell bundle materially. Escalated to TECH_DEBT.
- **`firebase.json` cache policy** is production-correct:
  - `/assets/**` and all `js/css/woff2/woff/ttf/otf` → `max-age=31536000, immutable` (Vite hashes filenames, safe to lock forever).
  - `/index.html` and `/app-version.json` → `no-cache, no-store, must-revalidate` (so the version watcher always sees a fresh copy).
  - Images (`png/jpg/jpeg/svg/webp/ico`) → `max-age=3600, must-revalidate` (short so we can swap illustrations without a rebuild).
  - `sitemap.xml` / `robots.txt` → 1 h, explicit content-type.
- **SPA rewrites** send every unknown path to `/index.html` — deep links and refreshes are free.

## 3. Cache-busting and the version watcher

Returning visitors can land on a cached `index.html` that references an old bundle. `src/lib/appVersion.ts` handles this:

1. CI writes `public/app-version.json = { "version": "<YYYY.MM.DD>-<sha7>" }` on every deploy.
2. Client polls `/app-version.json?t=<ts>` with `cache: "no-store"` — once at `+1500ms`, again on `visibilitychange → visible`, again on `window focus`.
3. If the server version differs from `APP_VERSION` baked into the bundle, the tab reloads exactly once per session (guarded by `sessionStorage["kvs-arrango:last-seen-version"]`).
4. Dev, Lovable preview, and lovableproject.com hosts are skipped — the watcher only runs on production hosts.

**Finding P2:** `APP_VERSION` in `src/lib/appVersion.ts` (currently `"1.1.18"`) is a hand-maintained constant, while CI writes a date-based version. The watcher will therefore always see a mismatch on the first post-deploy visit, forcing a reload. That behaviour is correct today (returning users get fresh code) but wasteful for new-tab visitors who already loaded the newest bundle. Fix: at build time, replace `APP_VERSION` with the CI version via a Vite `define` — then no-op reloads disappear. Escalated to TECH_DEBT.

## 4. Images & illustrations

- Every illustration under `src/assets/**` is stored as a `.png.asset.json` pointer to the Lovable CDN. Consumers read the pointer's `.url`. This means **no PNG bytes ship in the JS bundle** — they load lazily from the CDN with the browser's own cache.
- Consequence: `import "@/assets/foo.png"` is a bug (build fails). Always `import spec from "@/assets/foo.png.asset.json"` and use `spec.url`.
- CDN responses are long-cached at the edge. For LCP-critical images (Home hero, Student header), add a preload hint in `index.html`. **Finding P3:** no `<link rel="preload" as="image">` today. Adding one for the Home hero shaves ~200 ms off LCP on cold visits.
- No AVIF/WebP conversion pipeline in the app repo — the Lovable CDN handles format negotiation. Do not re-add `vite-imagetools`.

## 5. Fonts

- Four families loaded from Google Fonts in a single `@import` at the top of `src/index.css`: Fraunces, Inter, Space Grotesk, Plus Jakarta Sans.
- Only Fraunces + Inter are actually used everywhere. **Finding P4:** Space Grotesk + Plus Jakarta Sans are declared "reserved for occasional use" in DESIGN_SYSTEM but every page pays their download. Options: (a) drop them, or (b) move to per-page dynamic `@font-face` loads. Recommend (a) — they're unused in real pages today.
- Archivo Black is loaded on demand by `MaintenanceGate` — correct pattern.
- Missing today: `font-display: swap` is not set on the `@import`. Google's default is `auto` which blocks first paint. Add `&display=swap` to the URL.

## 6. Media (`PremiumVideoPlayer`) — the perf reference

The player is the strongest performance surface in the app. Copy its patterns for any new heavy component:

- `translateZ(0)` on wrapper + video → dedicated GPU layer.
- `will-change: transform` on wrapper and video; `will-change: transform` on the playhead knob.
- `contain: layout paint` on the player root — isolates paints so scrolling the surrounding page doesn't invalidate video composition.
- `-webkit-tap-highlight-color: transparent` on all buttons.
- Timeline scrubbing uses `pointermove` on `window`, unified for mouse + touch, no `requestAnimationFrame` needed because the browser already coalesces.
- Blurred-poster + `.kvs-shimmer` overlay while `readyState < 1` — no native spinner.
- Volume persisted in `localStorage["arrango:vol"]` so returning users skip the "why is this loud" moment.
- All `.kvs-*` animations short-circuit under `prefers-reduced-motion: reduce`.

## 7. Realtime and data fetching

- Supabase realtime is used via `useArrangementsRealtime` (Student, Arrangements) and `useAppBadgeWatcher` (AdminLayout). Both subscribe to a **single** channel per session and share it — no per-component sockets.
- `useAppBadgeWatcher` calls `navigator.setAppBadge()` where supported, and falls back to a canvas-drawn favicon. The canvas is drawn once per badge change, never per frame.
- `publishScheduled.ts` throttles the "publish due arrangements" RPC to at most once per 20 s per tab, opportunistically triggered by Student/Arrangements — no `setInterval`.
- No global data-fetching library today; TanStack Query is installed (`^5.83.0`) but not consistently used. **Finding P5:** ad-hoc `useEffect(() => supabase.from(...).select())` is scattered across admin pages and re-runs on every mount. Migrating hot admin pages (Arrangements, Teachers, Admins) to TanStack Query with `staleTime: 30_000` will materially cut network requests. Escalated to TECH_DEBT.

## 8. Rendering & re-render hygiene

- Components use `useMemo` / `useCallback` on hot paths (timeline scrubber, sheet cells).
- The arrangement sheet renders a real `<table>`; no virtualisation today. Fine for one day (~30 rows × 8 cols). If we introduce multi-day views, evaluate `@tanstack/react-virtual`.
- `React.StrictMode` is on in dev — double-invoked effects surface hidden bugs early.

## 9. Backend performance

- All hot reads use `SELECT` with explicit column lists — no `SELECT *`. RLS policies use `has_role()` (STABLE, security-definer) so they cache per statement.
- Weekly load ledger rebuild is O(week rows for teacher) — bounded by a two-digit constant, safe.
- **No index audit has been performed against the live database.** Escalated to Phase 5 KNOWN_LIMITATIONS. First things to check: `arrangements(status, arrangement_date)`, `weekly_sub_ledger(teacher_id, arrangement_date)`, `user_roles(user_id)`. Run `supabase--slow_queries` before Phase 5 closes to confirm.

## 10. Measurement plan (before Phase 5)

Not shipping perf claims without evidence. Baseline capture to do before Phase 4 closes:

1. Lighthouse (mobile, throttled 4G, Moto G) for `/`, `/student`, `/admin/arrangements`.
2. Coverage panel snapshot of the admin bundle (identifies unused code from `recharts`, `xlsx`, etc.).
3. `supabase--slow_queries` top 10.
4. Bundle analyzer (`vite-bundle-visualizer`) run once, output committed as `docs/perf/bundle-2026-07.svg`.

Results feed `KNOWN_LIMITATIONS` (Phase 5) with concrete numbers.

## 11. Cross-references

- CDN pointer pattern: [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) §7, [STORAGE.md](./STORAGE.md).
- Hosting config lives at `firebase.json` and is documented in [DEPLOYMENT.md](./DEPLOYMENT.md).
- CI cache-buster: [CI_CD.md](./CI_CD.md) §3.
