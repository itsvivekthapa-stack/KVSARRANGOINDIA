# Final Polish Pass — Production Readiness

One focused pass under remaining credits. No redesigns. Surgical fixes only.

## 1. Branding assets (favicon + logos)

- Upload `user-uploads://SITE_ICON.png` as the new favicon via `lovable-assets`, replace `public/favicon.png`, update `index.html` `<link rel="icon">`.
- Upload `user-uploads://NEW_HOMEPAGE_LOGO.png` as a single combined logo asset. Use it on the homepage in place of the current two separate KVS + PM SHRI images (one clean image, h-24 sm:h-32, centered, no divider).
- Sidebar/Dashboard logo (`AdminLayout.tsx`): increase KVS logo from h-11 to **h-14**, tighten text block, remove excess white box padding around it.
- Student header logo: bump to h-12 with proper alignment.

## 2. Browser title (context-aware)

- Update `index.html` default to `KVS Arrango`.
- Add a tiny `useDocumentTitle(title)` hook (or inline `useEffect` setting `document.title`) on each page:
  - `/` → `KVS Arrango`
  - `/student` → `Student Portal | KVS Arrango`
  - `/admin` → `Dashboard | KVS Arrango`
  - `/admin/arrango-gen` → `Arrango Gen | KVS Arrango`
  - `/admin/upload` → `Upload | KVS Arrango`
  - `/admin/arrangements` → `Arrangements | KVS Arrango`
  - `/admin/admins` → `Manage Admins | KVS Arrango`
  - `/admin/profile` → `Profile | KVS Arrango`
  - `/auth`, `/auth/forgot`, `/auth/reset` → matching titles.

## 3. Header / sticky bar consistency

`src/components/SiteHeader.tsx`:

- Same header for home + student. On homepage, header is **transparent at top, becomes sticky glass after scroll** (`useEffect` on `window.scroll`, toggle class once `scrollY > 24`).
- On student page, header stays sticky from load (current behavior).
- Both Student and Admin nav buttons share a unified "aura white" glass style — soft white background with subtle border, no maroon button. Active state = slightly stronger white + ring. No more maroon Admin pill.
- Brand text on right of logo: `KVS Arrango` (replacing "PM SHRI KVS No. 2 Delhi Cantt · Shift II" in the top bar) with a smaller `PM SHRI KVS No. 2 · Shift II` eyebrow below it on desktop.

## 4. Hover system (aura white)

`src/index.css`:

- Replace yellow `--accent-soft` hover with a neutral aura-white token: `hsl(0 0% 100% / 0.6)` over background, with subtle `box-shadow: 0 0 0 1px hsl(var(--border)), 0 6px 24px -10px hsl(0 0% 0% / 0.08)` on hover.
- Add a reusable `.aura-hover` utility class — applies the soft white background + animated subtle border (`transition: background-color, box-shadow, transform 200ms`).
- Apply `.aura-hover` to: homepage RoleCards, sidebar nav items, previous-arrangement cards, header nav links. Remove any remaining yellow accent backgrounds on hover/active.

## 5. Homepage portal cards

`src/pages/Index.tsx`:

- Swap `BookOpen` → `GraduationCap` (Student) and `KeyRound` → `ShieldCheck` (Admin) from lucide-react.
- Add subtle motion: `transition-transform duration-300`, on hover translate icon up by 2px and scale arrow. No framer-motion needed; pure tailwind transitions.
- Replace the two separate logos with the single new combined logo from §1.

## 6. Dashboard cleanup

`src/pages/admin/Dashboard.tsx`:

- Remove the **"New arrangement"** button from header; keep only `Generate` + the inline `Upload now` inside the Active Arrangement card. (Sidebar already has "Upload Arrangement", so no duplicate top-right CTA needed.)
- Increase sidebar logo size (see §1).
- Wrap stats fetch in a single function and re-run on window `focus` event + after any admin/arrangement mutation completes (simple `refetch` callback) so counters update immediately.

## 7. Admin counter accuracy + role management

**Counter fix (`src/pages/admin/Dashboard.tsx`):**

- Switch admins count to: `SELECT DISTINCT user_id FROM user_roles WHERE role IN ('admin','super_admin')` — already done but verify dedup works. Also exclude rows where the user no longer has a profile (left join to profiles, count where profile exists). This stops phantom counter rises.

**Role management UI (`src/pages/admin/Admins.tsx`):**

- When approving a pending user → open small dialog: "Assign role" → radio: Admin / Super Admin → confirm. Insert single row into `user_roles` with chosen role; mark profile approved.
- For existing admins, add a row-level action menu (dropdown):
  - **Promote to Super Admin** (if currently admin) — delete `admin` row, insert `super_admin` row in one transaction (RPC) so counter stays at 1.
  - **Demote to Admin** (if currently super_admin) — opposite.
  - **Remove access** — delete all role rows for that user.
- Create a Postgres RPC `set_user_role(target_user uuid, new_role app_role)` (security definer, checks caller has super_admin) that does `DELETE FROM user_roles WHERE user_id = target_user; INSERT INTO user_roles(user_id, role) VALUES (target_user, new_role);` — guarantees single-row-per-user and prevents duplicate counting.
- Subtle motion on row updates (`transition-all`, simple fade when row state changes).

## 8. Student portal polish

`src/pages/Student.tsx`:

- **Remove** the green "Live" pill in the section header.
- **Remove** the "Active" green pill inside the active arrangement card.
- Replace `Archive` icon with `Inbox`, `FileText` previous-card icon with `CalendarDays` for a calmer look.
- Reduce eyebrow weight: smaller, muted-foreground (drop the primary color from "ARRANGEMENT").
- Tighten spacing: section gap from `mt-16` to `mt-10`.
- Empty-state copy: shorter — "Today's arrangement hasn't been published yet."

## 9. Responsive + kiosk QA

After edits, verify in the preview at 320 / 375 / 390 / 768 / 1366 widths:

- Header doesn't wrap awkwardly; brand text hides below `md`.
- Sidebar collapses on mobile (existing behavior intact).
- Dashboard stats stack 1-col under 640px.
- Touch targets ≥ 40px (buttons already h-9/h-10 — verify nav links).
- No horizontal overflow on student preview page.

## Files touched

- `index.html`
- `public/favicon.png` (replace via `lovable-assets`)
- `src/assets/new-homepage-logo.png.asset.json` (new)
- `src/index.css` (aura-hover tokens + utility)
- `src/components/SiteHeader.tsx` (scroll-aware sticky, unified nav, brand text)
- `src/components/AdminLayout.tsx` (larger logo)
- `src/pages/Index.tsx` (new logo, new icons, motion)
- `src/pages/Student.tsx` (remove pills, polish)
- `src/pages/admin/Dashboard.tsx` (remove duplicate CTA, refetch on focus)
- `src/pages/admin/Admins.tsx` (role dialog + actions menu)
- New migration: `set_user_role` RPC + unique constraint check
- Small `useDocumentTitle` hook + applied to all pages  
  
The plan looks good overall.
  Before implementation, please also verify two remaining areas if they can be completed within the same credit budget:
  1. Arrangement/PDF output quality
  - Check for clipping, overflow, hidden content, cramped layouts, and large-data scenarios.
  - Ensure generated arrangement sheets remain readable and printable under worst-case conditions.
  2. Homepage spacing and hierarchy
  - Review for excessive whitespace, weak grouping, or layout imbalance.
  - Improve only where necessary without redesigning the page.
  If these can be included within budget, please add them to the plan. Otherwise prioritize the current plan and avoid expanding scope unnecessarily.

## Out of scope

- No new themes or color overhauls.
- No new pages, no auth flow changes, no generator/export logic changes.
- No animations beyond simple tailwind transitions.

## Expected outcome

Cohesive aura-white interaction system, single sticky header pattern, accurate admin counters with proper promote/demote flow, calmer student page, new branding everywhere, context-aware tab titles — all under remaining credits.  
