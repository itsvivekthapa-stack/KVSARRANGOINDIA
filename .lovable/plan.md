# Premium PWA Upgrade — All 24 Features

Scope is massive (24 items touching routing, data, UI, a11y, realtime, sharing). I'll ship in **4 sequenced batches**, each independently shippable and QA-verified before moving to the next. This keeps the app usable at every step and lets you demo progress to KVS HQ at any point.

## Why batches, not one big drop
Doing all 24 in a single pass would touch ~60 files at once and make regressions untraceable. Batching by dependency chain (infra → UX → power features → distribution) means every merge is safe.

---

## Batch A — Perceived speed & reliability (P0)
The "wow" batch. Biggest impact per hour, directly fixes flaky-Wi-Fi story.

1. **Route prefetch on hover/visible** — IntersectionObserver + `onMouseEnter` triggers dynamic `import()` for the target route. Reuses existing `React.lazy` chunks.
2. **Skeleton screens** — Replace spinners in Timetable, Arrangements, Teachers, Student with shimmer skeletons matching final layout.
3. **View Transitions API** — Wrap `navigate()` calls in `document.startViewTransition` with CSS fallback for Firefox.
4. **Stale-while-revalidate** — Tune React Query: `staleTime` per query, background refetch, cached-first paint.
5. **Smart retry w/ exponential backoff** — React Query `retryDelay: attempt => Math.min(1000 * 2**attempt, 8000)`, plus Supabase fetch wrapper.
6. **Offline banner** — Slim top strip via `navigator.onLine` + `online`/`offline` events. Non-blocking.
7. **Focus & scroll restoration** — `ScrollRestoration` component + focus ring restore on back/forward.

## Batch B — Trust & polish (P0/P1)
8. **Optimistic UI for arrangement publish/discard/schedule** — React Query `onMutate` + rollback on error with sonner toast.
9. **Dynamic theme-color per route** — `<meta name="theme-color">` swapped in route effect (orange home, dark admin, cream student).
10. **Haptic feedback** — `navigator.vibrate([10])` on publish, `[20,30,20]` on destructive, guarded for iOS (no-op).
11. **Crash boundary with Report button** — Global `<ErrorBoundary>` with branded fallback, "Send report" writes to a new `client_error_reports` table via edge function.
12. **Undo toast on destructive actions** — Delete teacher / discard draft / cancel arrangement: soft-delete + 5s sonner toast with Undo action that restores.

## Batch C — Admin superpowers & a11y (P1)
13. **Command palette (Ctrl/⌘K)** — `cmdk` (shadcn primitive already available). Actions: navigate, publish, upload, add teacher, search arrangement.
14. **Full keyboard nav + visible focus rings** — Audit every icon button, add `:focus-visible` ring using existing tokens.
15. **Screen reader labels on arrangement grid** — `aria-label` per cell: "Period 3, Class XI-C, substitute Mr. Verma".
16. **Reduced-motion + high-contrast + large-text honored** — Extend existing `prefers-reduced-motion` coverage, add `prefers-contrast` and honor OS text scaling (rem-based sizing audit).
17. **i18n scaffolding** — Install `i18next` + `react-i18next`, wrap app in provider, extract ~30 core strings to `en.json`. No translation yet — just the switch-ready wiring.
18. **Audit trail viewer** — New `/admin/audit` page reading existing audit backbone. Timeline UI grouped by day/actor.

## Batch D — Realtime, sharing, distribution (P1)
19. **Background Sync write queue** — Register `sync` event in SW, IndexedDB queue for mutations, replay on reconnect. Toast: "Saved — will sync when online."
20. **Realtime co-editing** — Supabase Realtime channel per arrangement draft, presence + broadcast for cell edits, conflict-free last-writer-wins with author badge.
21. **Web Share API on arrangement PDFs** — `navigator.share({ files: [pdf] })` with download fallback.
22. **QR install code on homepage** — Small "Install on your phone" card with QR pointing to kvsarrango.web.app.
23. **Deep links polish** — Verify `/student/:class`, `/admin/arrangements/:id` all render correctly on cold load; add canonicals.
24. **Per-route OG images** — Edge function `og-image` renders PNG per route (school name + date + title) using satori. Meta tags updated in `index.html` template + per-route via helmet.

---

## Technical notes
- **New deps**: `cmdk`, `i18next`, `react-i18next`, `satori`, `@resvg/resvg-wasm` (OG images), `idb` (background sync queue).
- **New tables**: `client_error_reports` (id, user_id, url, message, stack, ua, created_at) with RLS.
- **New edge functions**: `og-image`, `client-error-report`.
- **SW changes**: Add background-sync handler alongside existing Workbox generateSW config; keep NetworkFirst nav strategy.
- **No changes** to: arrangement engine, ingestion pipeline, existing auth/RLS.

## QA per batch
Each batch ends with: build passes, Playwright smoke on homepage + `/admin/timetable` + `/student`, manual test of the batch's headline feature on 375px viewport, and a structured QA report in chat (scope, scenarios tested, bugs fixed, edge cases, known limits).

## Risk & rollback
- Every batch is a discrete set of files; nothing is a hard replacement of existing behavior.
- Realtime co-editing (#20) is the highest-risk item — will ship behind a per-user feature flag first.
- Background Sync (#19) requires the existing SW; guarded to never activate in Lovable preview per your PWA memory.

## Estimated turns
Batch A: 1 turn. Batch B: 1 turn. Batch C: 2 turns (i18n scaffold + audit UI take space). Batch D: 2 turns (Realtime + OG image function).

Approve and I start with **Batch A** in the next turn.
