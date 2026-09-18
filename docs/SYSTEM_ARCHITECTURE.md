---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# SYSTEM ARCHITECTURE

> Visual diagram: [`/mnt/documents/kvs-arrango-architecture.mmd`](../mnt/documents/kvs-arrango-architecture.mmd) (also embedded in this chat as an artifact).

> How KVS ARRANGO is actually put together, end to end. Every box in the diagram maps to a real file, table, bucket, or hosted service in the current codebase.

## 1. Ten-thousand-foot view

```text
                        ┌─────────────────────────────────────────────────────┐
                        │                     Teachers & Admins                │
                        │        (phones · laptops · school desktops)          │
                        └───────────────┬─────────────────────────────────────┘
                                        │  HTTPS
                                        ▼
                        ┌─────────────────────────────────────────────────────┐
                        │       Firebase Hosting  —  kvsarrango.web.app        │
                        │  · Static Vite build served with immutable caching   │
                        │  · SPA rewrite → /index.html                         │
                        │  · index.html + app-version.json served no-cache     │
                        └───────────────┬─────────────────────────────────────┘
                                        │  Client-side fetch (@supabase/supabase-js)
                                        ▼
                        ┌─────────────────────────────────────────────────────┐
                        │             Lovable Cloud  (managed Supabase)        │
                        │  ┌─────────────────┐  ┌────────────────┐             │
                        │  │  Postgres + RLS │  │  Auth          │             │
                        │  │  · 12 tables    │  │  · email+pass  │             │
                        │  │  · RPC funcs    │  │  · Google OAuth│             │
                        │  │  · triggers     │  │  · pwd reset   │             │
                        │  └─────────────────┘  └────────────────┘             │
                        │  ┌─────────────────┐  ┌────────────────┐             │
                        │  │  Storage (3)    │  │  Edge Functions│             │
                        │  │  · arrangements │  │  · arrango-ai  │             │
                        │  │  · profile-media│  │  · parse-tt-ai │             │
                        │  │  · tutorials    │  │                │             │
                        │  └─────────────────┘  └────────────────┘             │
                        │  ┌───────────────────────────────────────┐           │
                        │  │  Lovable AI Gateway  (Gemini + OpenAI)│           │
                        │  └───────────────────────────────────────┘           │
                        └─────────────────────────────────────────────────────┘

           ▲                                          ▲
           │                                          │
           │  auto-sync (bidirectional)               │  build + deploy
           │                                          │
   ┌───────┴────────┐                        ┌────────┴────────────┐
   │  Lovable editor│───────────────────────▶│  GitHub main branch │
   └────────────────┘                        └────────┬────────────┘
                                                      │  workflow_dispatch / push
                                                      ▼
                                             ┌────────────────────┐
                                             │  GitHub Actions    │
                                             │  firebase-deploy   │
                                             │  · npm ci          │
                                             │  · type-check      │
                                             │  · npm run build   │
                                             │  · bump version    │
                                             │  · firebase deploy │
                                             └────────────────────┘
```

## 2. Runtime — the browser

**Stack:** React 18 + Vite 5 + TypeScript 5 + Tailwind v3 + shadcn/ui + Radix + React Router v6 + TanStack Query.

**Entry:** `src/main.tsx` boots three global concerns before rendering `<App />`:
1. `initAppVersionWatcher()` — polls `/app-version.json` and reloads once per new deploy. This is our cache-busting story.
2. `loadActiveTimetable()` — pulls the active `timetable_versions` + `teachers` rows into an in-memory `TEACHERS` array so `generator.ts` can run synchronously.
3. Image right-click / drag guards — deterrent only; not a security control.

**Shell (`src/App.tsx`):** `QueryClientProvider → TooltipProvider → BrowserRouter → AuthProvider → Toaster + Sonner → MaintenanceGate → AppShell(useAppBadgeWatcher) → Routes`.

**Routing:** Every route is declared in `App.tsx`. There is no lazy code-splitting today — all routes ship in the main bundle. This is deliberate (bundle is small, connections are slow, one round-trip is faster than N).

Public routes: `/`, `/student`, `/auth`, `/forgot-password`, `/reset-password`, `*` (NotFound).
Gated routes: `/pending-approval`, `/admin/**` (Dashboard, Upload, Arrangements, Arrangements/:id/draft, Admins, Profile, ArrangoGen, Timetable, Teachers, Tutorial, Tutorial/upload).

**Auth state:** `src/lib/auth.tsx` owns the session, the role, and the profile. It:
- Subscribes to `supabase.auth.onAuthStateChange`.
- Loads `user_roles` and `profiles` in parallel on any auth change.
- Signs `avatar_url` / `banner_url` paths from the private `profile-media` bucket into short-lived URLs.
- Throttles `last_login` writes to at most once per 2 minutes per tab.
- Refreshes on window focus / visibility change so multi-tab state stays coherent.

**Global side-effects (hooks):**
- `useAppBadgeWatcher` — subscribes to arrangement changes and drives the PWA badge (`navigator.setAppBadge`) with a canvas favicon fallback.
- `useArrangementsRealtime` — Supabase realtime channel for the Student page and admin list.
- `useTimetableSync` — pulls timetable updates during admin editing.

## 3. Backend — Lovable Cloud

### 3.1 Tables (12)
`activity_logs`, `app_settings`, `arrangement_drafts`, `arrangement_runs`, `arrangements`, `profiles`, `teacher_aliases`, `teachers`, `timetable_versions`, `user_roles`, `weekly_sub_count`, `weekly_sub_ledger`. Full schema is documented in **DATABASE_ARCHITECTURE.md** (Phase 2). Every one of them has RLS on and explicit grants.

### 3.2 Security-definer functions (RPCs called from the client)
- `has_role(uid, role) → boolean` — canonical role check.
- `is_admin(uid) → boolean` — sugar over `has_role`.
- `request_admin_access(note)` — server-side 2-minute cooldown, resets rejection state.
- `set_user_role(target, role)` — Primary-Administrator-only role changes.
- `reject_admin_access(target, reason)` — records rejection with reason.
- `open_arrangement_draft(arr_id) → uuid` / `publish_arrangement_draft(...) → uuid` / `discard_arrangement_draft(id)` — the Draft system. Publish preserves `uploaded_by`, only updates `last_edited_*`.
- `apply_weekly_sub_counts(date, entries)` / `reset_weekly_sub_counts(teacher, week_start)` — ledger-based weekly load tracking.
- `publish_due_arrangements()` — promotes scheduled arrangements when their time arrives.
- `find_profile_for_recovery(email)` — password-reset helper.
- `handle_new_user()` — trigger on `auth.users` insert. First user becomes `super_admin` and is auto-approved; everyone else lands as `pending_admin`.
- `archive_old_active()`, `set_updated_at()` — internal maintenance triggers.

### 3.3 Storage buckets
| Bucket | Public | Purpose |
|--------|:------:|---------|
| `arrangements` | Yes | Published PDF/PNG sheets. Fast student-facing reads. |
| `profile-media` | No | Avatars, banners. Signed URLs only. |
| `tutorials` | No | The Administration Walkthrough video (tus resumable uploads via `tus-js-client`). |

### 3.4 Edge functions
- `arrango-ai-assist` — natural-language help for administrators (Lovable AI Gateway).
- `parse-timetable-ai` — extracts structured timetable rows from uploaded documents.

## 4. Deployment — the pipeline

Chain: **Lovable editor → GitHub `main` → GitHub Actions → Firebase Hosting live channel.**

Every push to `main`:
1. `npm ci`
2. Overwrite `public/app-version.json` with `YYYY.MM.DD-<sha7>` (cache-buster)
3. `tsc --noEmit` against `tsconfig.app.json`
4. `npm run build`
5. Verify `dist/index.html` exists
6. `FirebaseExtended/action-hosting-deploy@v0` → project `kvsarrango`, channel `live`

If any step fails, deploy is skipped, live site stays untouched, GitHub emails the owner. Full details in `CI-CD.md` (to be canonicalized in `docs/CI_CD.md` during Phase 4).

## 5. Environments

There is one production environment: `kvsarrango.web.app` (+ preview `kvsarrango.firebaseapp.com`). Lovable's ephemeral preview URL (`id-preview--...lovable.app`) serves as staging for in-flight edits. There is no separate dev/staging Cloud project today; the same backend serves the preview and production frontends. See **KNOWN_LIMITATIONS.md** (Phase 5) for the tradeoff.

## 6. Data flow — publishing an arrangement (canonical happy path)

```
Admin uploads PDF/PNG                            Public teacher opens /student
      │                                                       │
      ▼                                                       │
Upload.tsx                                                    │
   1. supabase.storage.arrangements.upload(file)              │
   2. insert into public.arrangements                         │
      (uploaded_by, uploaded_by_name, file_url, run_id?)      │
   3. if run_id set → apply_weekly_sub_counts(date, entries)  │
   4. row's `status` = 'active' or 'scheduled'                │
      │                                                       │
      ▼                                                       │
Trigger archive_old_active()                                  │
   sets any previously active arrangement to 'archived'       │
      │                                                       │
      ▼                                                       ▼
Supabase Realtime channel  ─────────────────────►  useArrangementsRealtime
                                                        │
                                                        ▼
                                                  Student.tsx renders newest active row
                                                  useAppBadgeWatcher raises badge count
```

Editing path:
```
Primary Admin clicks Edit                Draft form                   Publish
      │                                       │                          │
      ▼                                       │                          │
open_arrangement_draft(arr_id) ──►   ArrangementDraft.tsx        publish_arrangement_draft(...)
   creates or reuses 'open' draft     substitute picker            · writes new file to arrangements bucket
                                      (PGT gate, availability)     · updates arrangement_runs.cells
                                                                   · updates arrangements.file_url
                                                                   · updates last_edited_by(+_at, +count)
                                                                   · uploaded_by UNCHANGED (H4)
```

## 7. Cross-cutting concerns

- **Realtime.** Supabase channels drive both the Student page and the admin arrangement list. No polling.
- **Cache busting.** `public/app-version.json` is served with `Cache-Control: no-cache`. `initAppVersionWatcher` polls it every few minutes and on focus; a version change triggers a single `location.reload()`.
- **Maintenance mode.** `MaintenanceGate` wraps every route. When active, only the owner email (`itsvivekthapa@gmail.com`) can bypass. Deactivation is time-based.
- **App badge.** `useAppBadgeWatcher` uses the Web App Badging API on Android PWA + supported desktop browsers, and paints a red dot on the favicon as a fallback via `src/lib/appBadge.ts`. Cleared when the user views the latest arrangement on `/student`.
- **Right-click deterrent.** `main.tsx` blocks `contextmenu` and `dragstart` on `<img>` elements. Cosmetic only.

## 8. What lives where — quick index

| Concern | File(s) |
|---------|---------|
| Route table | `src/App.tsx` |
| Auth + session + profile | `src/lib/auth.tsx` |
| Supabase client | `src/integrations/supabase/client.ts` (auto-gen, do not edit) |
| Arrangement engine | `src/lib/generator.ts` + `src/lib/timetable.ts` |
| Runtime timetable store | `src/lib/timetableStore.ts` |
| Weekly load | `src/lib/weeklyLoad.ts` + `weekly_sub_ledger`/`weekly_sub_count` tables |
| Publish scheduler | `src/lib/publishScheduled.ts` + `publish_due_arrangements()` RPC |
| App version cache-bust | `src/lib/appVersion.ts` + `public/app-version.json` |
| Badge API + fallback | `src/lib/appBadge.ts` + `src/hooks/useAppBadgeWatcher.ts` |
| Design tokens | `src/index.css` + `tailwind.config.ts` |
| Maintenance gate | `src/components/MaintenanceGate.tsx` |
| CI/CD | `.github/workflows/firebase-deploy.yml` |
| Hosting config | `firebase.json` |

## 9. Diagrams to add in later phases

- ERD (Phase 2, in `DATABASE_ARCHITECTURE.md`)
- Auth state machine (Phase 2, in `AUTHENTICATION.md`)
- Arrangement engine decision tree (Phase 2, in `ARRANGEMENT_ENGINE.md`)
- Component hierarchy (Phase 3, in `COMPONENT_LIBRARY.md`)
