# Polish Pass — Production Readiness

Tight, surgical pass. No redesigns, no new features, no animations. Six focused fixes.

## 1. Logo system (highest priority)

- Re-upload the **original** KVS and PM SHRI logos (the ones you shared, not the bg-removed versions) via `lovable-assets` so they render crisp. Replace `src/assets/kvs-logo.png` and the combined logo in place.
- **Homepage:** show the two original logos side-by-side at a real size (h-20 sm:h-24), centered, with a thin divider — no Arrango wordmark below them. Arrango is referenced only in the page copy.
- **Student header:** KVS logo only at h-12, tightly aligned with the school name (single line, no truncation on desktop).
- **Admin sidebar:** **remove the Arrango icon + wordmark entirely.** Sidebar header = KVS logo (h-10) + "PM SHRI KVS No. 2" in one row. Clean, single mark.
- **Arrango Gen page:** drop the `arrango-icon.png` next to the H1. Title stands alone.

## 2. Homepage cleanup (`src/pages/Index.tsx`)

- Remove the standalone Arrango wordmark block and the orange divider.
- Collapse vertical spacing: top section becomes Logos → School name → one-line tagline ("Daily teacher arrangement system") → Student/Admin cards. Everything fits in roughly one viewport on desktop.
- Cards: tighten padding, equalize heights, remove the floating arrow if it feels disconnected.

## 3. Dashboard overview (`src/pages/admin/Dashboard.tsx`)

- Remove the all-caps "WELCOME BACK, …" banner. Replace with a compact header row: "Overview" (H1, left) + "New arrangement" button (right) — single row, no orphan button floating above the title.
- Stats cards: keep the 3 cards but tighten — smaller icon chip, number + label on one tight block, equal heights, less internal padding.
- "Active arrangement" card sits directly under stats with reduced top margin. Empty state becomes one tight column (icon + line + Upload button) instead of a huge empty card.
- Net effect: dashboard fits cleanly on one screen at 1366×768, no large dead zones.

## 4. Student view (`src/pages/Student.tsx`)

- Replace "TODAY'S NOTICE / Latest arrangement" with a single web-app-style header: small eyebrow `ARRANGEMENT` + H1 showing the date (e.g. "Monday, 1 June 2026"), and a status pill (Active/None) inline.
- Remove decorative orange underline. Tighten the empty-state copy.

## 5. Arrangement export (`ArrangementSheet.tsx` + generator)

- **Co-covered fallback fix:** in `src/lib/generator.ts`, when the shared-slot partner is also absent, fall back to the normal substitute search (lowest-load free teacher) instead of writing `—(co-covered)`. Only print `SELF STUDY` when literally nobody is free school-wide that period.
- **Sheet layout:** in `ArrangementSheet.tsx`, set fixed column widths (S.No 5%, Names 18%, periods split equally), `table-layout: fixed`, `word-wrap: break-word`, and reduce font to 11px when row count > 8 so nothing clips. Add a footer line with date + page count to keep proportions on tall sheets.

## 6. Sidebar / header consistency

- Admin sidebar bottom: keep red bg, but match the home pill style — Student/Admin nav row at the top of the sidebar **removed** (they're inside the app already). The role chip ("Super Admin") becomes a small muted tag, not full-width.
- Ensure both Student page header and Admin top bar use the same height (h-16) and same logo size so switching between them feels like one product.

## Technical notes

- Files touched: `src/pages/Index.tsx`, `src/pages/Student.tsx`, `src/pages/admin/Dashboard.tsx`, `src/pages/admin/ArrangoGen.tsx`, `src/components/SiteHeader.tsx`, `src/components/AdminLayout.tsx`, `src/components/ArrangementSheet.tsx`, `src/lib/generator.ts`, and the two logo asset pointers.
- No DB changes, no new packages, no route changes.
- Mobile: verify at 390px after each file — header/logo wrap, dashboard stats stack to 1 col, sidebar collapses (existing behavior).

## Out of scope

Animations, color/theme changes, new pages, auth changes, backend changes, complete redesigns.  
  
Ideally I'd want:

- 320px
- 375px
- 390px
- 768px As Well!