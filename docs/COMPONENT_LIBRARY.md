---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# COMPONENT LIBRARY

> Every application-owned component under `src/components/**` catalogued with purpose, prop contract, and where it is used. Excludes vendored shadcn primitives under `src/components/ui/**` — those follow upstream shadcn/ui documentation and should not be forked.

## 1. Layout & chrome

### `AdminLayout` (`AdminLayout.tsx`)
Persistent shell for every route under `/admin/*`. Owns the left rail (`ref-sidebar-*`), topbar, auth guard, and admin nav. Renders `<Outlet />` inside a scrollable main region. Also mounts `useAppBadgeWatcher` so the tab/app badge updates whenever the admin session is alive.

- **Props:** none.
- **Consumers:** `App.tsx` route tree.
- **Notes:** the rail collapses at `<1280px` to icon-only, and to a drawer at `<1024px`. Do not add a second sidebar variant — extend this one.

### `SiteHeader` (`SiteHeader.tsx`)
Glass-morphism header for public + student surfaces. Carries the PM SHRI → KVS → ARRANGO logo triad and the primary nav.

- **Props:** none.
- **Consumers:** `Index.tsx`, `Student.tsx`, `NotFound.tsx`.

### `SiteFooter` (`SiteFooter.tsx`)
Public footer with the "powered by" marquee. Only used on Home + Student.

- **Props:** none.

### `PageHeader` (`PageHeader.tsx`)
Small admin sub-header for individual admin pages (title + optional actions slot). Sits *inside* `AdminLayout`, not a replacement for it.

- **Props:** `title: string`, `description?: string`, `children?: ReactNode` (right-aligned action slot).

### `Brand` (`Brand.tsx`)
The ARRANGO wordmark by itself. Used in the sidebar and the auth shell.

- **Props:** `size?: "sm" | "md" | "lg"`.

### `NavLink` (`NavLink.tsx`)
Thin wrapper over react-router's `NavLink` that applies our active-state classes. Use this — never react-router's `NavLink` directly.

- **Props:** same as react-router `NavLinkProps`.

### `CreditLine` (`CreditLine.tsx`)
Renders the "Frontend of Homepage & Student Page by Nikunj Kumar / KVS Arrango · v1.1.x" line. Version string is defined in this file — single source of truth.

- **Props:** `variant?: "public" | "admin"` (adjusts contrast).

## 2. Data-entry & sheet components

### `ArrangementSheet` (`ArrangementSheet.tsx`)
The visual arrangement table. Renders a day's arrangement as a printable sheet with header (school, date, day), the period grid, and the substitution rows. Consumed by `Student.tsx` for reading, `Arrangements.tsx` for admin preview, and `ArrangementDraft.tsx` in edit mode.

- **Key props:** `rows: ArrangementRow[]`, `date: string`, `day: string`, `periodCount: number`, `editable?: boolean`, `onCellChange?(row, period, next)`.
- **Density:** tight (`arrangement-row` utility class). Sticky header for long days.

## 3. Media

### `PremiumVideoPlayer` (`PremiumVideoPlayer.tsx`)
Fully custom media player. No native chrome. Hardware-accelerated. Handles keyboard shortcuts, double-tap to skip, PiP, fullscreen, persisted volume.

- **Props:** `src: string`, `poster?: string`, `className?: string`, `title?: string`.
- **Consumers:** `pages/admin/Tutorial.tsx`.
- **Keyboard:** `Space`/`k` toggle, `←`/`→` ±5s, `j`/`l` ±10s, `f` fullscreen, `m` mute, `↑`/`↓` volume ±5%, `p` PiP. Documented again in ACCESSIBILITY §4.
- **Persisted state:** `localStorage["arrango:vol"]`.
- **Visual exception:** this component uses `text-white` / `bg-black` deliberately — see DESIGN_SYSTEM §8.

## 4. Auth surfaces

### `auth/AuthShell` (`AuthShell.tsx`)
Two-column layout for the auth pages. Left = form slot (children), right = `AuthShowcase`.

- **Props:** `children: ReactNode`, `illustration: keyof typeof authIllustrations` (selects the showcase asset).

### `auth/AuthShowcase` (`AuthShowcase.tsx`)
The illustrated right panel of the auth shell. Hidden below `lg`.

- **Props:** `illustration: keyof typeof authIllustrations`.

### `auth/SocialIcons` (`SocialIcons.tsx`)
Small icon set for the Google-OAuth button on the auth pages. Not general-purpose — do not import elsewhere.

### `auth/authIllustrations.ts`
Static map of showcase illustration keys → CDN URLs. Update this when adding a new auth surface, not the components that consume it.

### `PasswordInput` (`PasswordInput.tsx`)
Password field with a built-in show/hide toggle. Always use this instead of a raw `<Input type="password">`.

- **Props:** all standard `<input>` props except `type`; adds `visibleByDefault?: boolean`.

## 5. Maintenance & system

### `MaintenanceGate` (`MaintenanceGate.tsx`)
Full-screen gate that renders during scheduled downtime windows. Displays the transparent-stroke "KVS ARRANGO" wordmark (Archivo Black), a live countdown, and contact info. Reads its target from a hardcoded constant; the maintenance window is time-boxed, not toggle-driven.

- **Props:** none.
- **Consumers:** `App.tsx` (mounted above the router).
- **Notes:** cache-busts stale sessions via `localStorage["arrango:maintenance:v"]`.

## 6. Cross-cutting hooks (recap — hooks live under `src/hooks/`)

Not components, but referenced heavily by components in this library. Listed here so a reader can find them from a component:

- `useAppBadgeWatcher` — mounts inside `AdminLayout`; keeps the tab/app icon badge in sync with new arrangements. See PERFORMANCE_GUIDE (Phase 4) for the badge strategy.
- `useArrangementsRealtime` — Supabase channel subscription for live arrangement changes; consumed by `Student.tsx` and `Arrangements.tsx`.
- `useDocumentTitle` — sets `<title>` per route; called from each page.
- `useTimetableSync` — pulls the current timetable into local state; used by `Timetable.tsx` and `ArrangoGen.tsx`.
- `use-mobile` — media-query hook (`< md`). Used to swap header layout and to hide showcase panels.
- `use-toast` — the toast store; every RPC error path calls it.

## 7. What's NOT here (deliberate)

- **shadcn/ui primitives** (`src/components/ui/**`) — vendored, follow upstream docs. Do not extend or theme in place; wrap them if you need behaviour.
- **Page components** (`src/pages/**`) — each page is a composition, not a reusable component. Documented where relevant in UI_UX_GUIDELINES and ARRANGEMENT_ENGINE.

## 8. Findings from the Phase 3 catalogue pass

Recorded here, escalated to TECH_DEBT (Phase 5):

- **`Brand` and `SiteHeader` both hard-code the logo triad ordering.** Extract a single `LogoTriad` component so the PM SHRI → KVS → ARRANGO order can never drift between pages.
- **`CreditLine` version string is a local constant.** Move to a shared `src/lib/appVersion.ts` (which already exists) so the deploy version and credit-line version cannot desync.
- **`AuthShowcase` illustration keys are a stringly-typed enum via `keyof typeof`.** Adequate today; if the set grows past ~8 entries, promote to a discriminated union with per-illustration prop types.
- **`PageHeader` accepts a free-form `children` for actions.** Consider a named `actions` slot so alignment is guaranteed.

None of these are blocking. All fixable in a dedicated Phase-4 hygiene pass.

## 9. Cross-references

- Visual tokens each component consumes: [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)
- Layout / shell rules: [UI_UX_GUIDELINES.md](./UI_UX_GUIDELINES.md)
- Accessibility contracts per component: [ACCESSIBILITY.md](./ACCESSIBILITY.md)
