
# Final Production Polish — KVS Arrango

Scoped to the 9 remaining issues. No experimental redesigns, no new features.

## 1. Favicon actually loads
- Replace `public/favicon.png` with the uploaded `SITE_ICON-2.png` (the navy/white "O" mark) via `code--copy user-uploads://SITE_ICON-2.png public/favicon.png` (overwrite).
- In `index.html`: hard-pin `<link rel="icon" type="image/png" href="/favicon.png?v=3" />`, add `apple-touch-icon`, and remove any stale `.ico` reference so the browser stops serving the cached one.

## 2. Kill the remaining yellow
- `src/index.css`: remove yellow `--accent` usage on hover/active states. Audit and replace every `bg-accent`, `bg-accent-soft`, `text-accent`, `ring-accent`, `data-[state=active]:bg-accent` in app code with the neutral `aura-hover` (soft white) or `bg-primary-soft` token. Specifically:
  - `Arrangements.tsx` — "Set active" amber button → neutral outline with subtle primary tint.
  - Sidebar active state (`AdminLayout.tsx`) — already maroon bg; ensure no yellow text.
  - Select/Dropdown items (the orange "8 periods" highlight in screenshot) → override `[data-highlighted]` and `[data-state=checked]` in `src/components/ui/select.tsx`, `dropdown-menu.tsx`, `command.tsx` to use `bg-primary-soft text-primary` instead of accent.
  - `SummaryCard` highlight ring → `ring-primary/20`, icon → primary-soft.

## 3. Sticky headers everywhere
- `SiteHeader.tsx`: keep `sticky top-0 z-30`, but in `student` variant always-visible glass (already), confirm parent containers don't have `overflow-hidden` that breaks sticky. Audit `src/pages/Student.tsx` root wrapper.
- `AdminLayout.tsx`: add a desktop top bar (`sticky top-0 z-20 glass-header`) showing breadcrumb/page title + user pill, so admin pages have a sticky header parallel to mobile. Sidebar is already sticky.

## 4. Dashboard hierarchy & spacing
- `Dashboard.tsx`: 
  - Tighten header block, add a one-line subtitle ("Today, {date} · Shift II").
  - Stats: switch to 2x2 on mobile (currently stacks), 3-col desktop with equal heights, larger numerals, muted label above value (label-then-number reads cleaner).
  - "Active arrangement" card: split into two columns on desktop — title/date left, quick actions right (Download, Manage, Replace).
  - Add a compact "Recent activity" strip (last 3 from `activity_logs`) below.

## 5. Logo sizing/consistency
- Sidebar `AdminLayout.tsx`: KVS tile `h-14 w-14` → `h-16 w-16`, increase wordmark to `text-[15px]`, give the lockup more breathing room.
- Mobile admin header: KVS `h-9` → `h-11`.
- Student header & homepage KVS marks bumped one step to match.

## 6/7. Glass + motion polish
- `index.css`: strengthen `.glass-header` (`backdrop-blur-xl`, `bg-background/70`, hairline border, subtle bottom shadow on scroll via `data-scrolled` attr toggled by SiteHeader).
- Add reusable utilities: `.lift-hover` (translateY(-2px) + shadow), `.fade-in-up` keyframe, `.shimmer` for skeletons.
- Apply: RoleCards (lift + arrow translate), SummaryCards (lift), nav links (already aura), Sidebar nav (subtle slide-in active indicator bar).
- Use `framer-motion` (already installed) only for: page fade-in on Dashboard/Student route changes, stagger on stats cards mount. No new deps.

## 8. Branded auth emails (no Pro required)
- Run `email_domain--check_email_domain_status`. If no domain, surface the email setup dialog once; otherwise proceed.
- `email_domain--scaffold_auth_email_templates`, then style all 6 templates in `supabase/functions/_shared/email-templates/`:
  - Centered KVS logo (uploaded via `supabase--storage_upload` to `email-assets` bucket).
  - Wordmark "KVS Arrango" + "PM SHRI KVS No. 2 · Shift II" tagline.
  - Primary button: deep maroon `#7a1f2b`, white text, 10px radius, 14px/24px padding.
  - Serif heading (Georgia fallback), Inter/Arial body, generous 32px container padding, hairline divider, soft footer with school address line.
  - Copy matches app tone ("Reset your password", "Confirm your KVS Arrango account").
- Deploy via `supabase--deploy_edge_functions` `["auth-email-hook"]`.

## 9. Generator & sheet stability (the "shaking" / 25-absent bug)
- `src/lib/generator.ts`: review the substitution loop. Likely cause of phantom "co-covered/SELF STUDY" rows when many teachers absent: the fallback branch fires even when the absent teacher had a free period (no class to cover). Guard: only emit a cell when `timetable[teacher][period]` has an actual class assignment. Skip empty periods entirely (leave cell blank, not SELF STUDY).
- Cross-check teacher roster against the uploaded `Time Table wef 01.05.2026-2.xlsx` — ensure `src/lib/timetable-data.json` has all teachers from the sheet so the dropdown doesn't miss anyone.
- `ArrangementSheet.tsx`: when row count > 15, drop base font to 10px, padding to 4px, and switch to landscape A3-equivalent canvas width (1400px) so wide tables don't get squished. Add `page-break-inside: avoid` per row pair.
- `arrangoExport.ts`: bump html2canvas scale to 2 for >15 rows so the PDF stays crisp at the larger canvas.

## Verification before marking done
- Open preview at 375px and 1440px: confirm favicon, no yellow, sticky headers on `/`, `/student`, `/admin`, `/admin/arrangements`.
- Generate a 25-absent arrangement, download PDF, inspect — no shaking, no spurious SELF STUDY on empty periods, all columns fit.
- Trigger password reset, screenshot the rendered email preview from Cloud → Emails.

## Files touched
`public/favicon.png`, `index.html`, `src/index.css`, `src/components/SiteHeader.tsx`, `src/components/AdminLayout.tsx`, `src/components/ui/{select,dropdown-menu,command}.tsx`, `src/pages/Index.tsx`, `src/pages/Student.tsx`, `src/pages/admin/{Dashboard,Arrangements,ArrangoGen}.tsx`, `src/lib/generator.ts`, `src/lib/arrangoExport.ts`, `src/components/ArrangementSheet.tsx`, `supabase/functions/_shared/email-templates/*.tsx`, `supabase/functions/auth-email-hook/`.

## Out of scope
New pages, new auth flows, new themes, schema changes beyond what scaffold tools require.
