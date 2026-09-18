---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# UI / UX GUIDELINES

> Layout, page shells, mobile behaviour, and the house rules that keep KVS ARRANGO's screens feeling like one product. Grounded in the actual pages under `src/pages/**`. For colour and typography tokens, see [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md).

## 1. Page shells

KVS ARRANGO uses three distinct shells. Every page must belong to exactly one.

### 1.1 Public shell — reader surfaces
Used by: `Index.tsx` (Home), `Student.tsx`, `NotFound.tsx`.

- `SiteHeader` on top (glass-header, PM SHRI → KVS → ARRANGO triad, single nav row).
- Wide, single-column reading rhythm; content max-width ~1200 px.
- Warm ivory canvas; hero surfaces use `dotted-bg` behind imagery.
- `SiteFooter` at the bottom, followed by `CreditLine` (v1.1.x badge).
- Footer marquee (Firebase / Cloudflare / Meta / Arrango logos, monochrome) loops via `animate-marquee`.

### 1.2 Auth shell
Used by: `Auth.tsx`, `ForgotPassword.tsx`, `ResetPassword.tsx`, `PendingApproval.tsx`.

- Two-column on desktop (`≥lg`): form panel left, `AuthShowcase` illustration right.
- On mobile: single column, illustration hidden, form-first, no topbar chrome.
- Composed exclusively from `auth-*` utility classes in `index.css`. Do not add page-local overrides.
- No `SiteFooter` — auth surfaces carry only the credit line at the bottom.

### 1.3 Admin shell
Used by: everything under `src/pages/admin/*`.

- Rendered via `AdminLayout` — persistent left rail (`ref-sidebar-*`) + main scroll area.
- Sidebar collapses to an icon rail on `<1280px` and to a drawer on `<1024px`.
- Content area gets its own topbar strip (`glass-header`) with breadcrumbs / page title / user chip.
- Data-entry pages (Upload, Timetable, ArrangementDraft, ArrangoGen) additionally opt into the `upload-page` canvas so the input mode is visually distinct.

## 2. Mobile-first rules

1. **Single-column below `md`.** Every multi-column layout collapses to a stack. Test at 375 px width before shipping.
2. **Header pills over dropdowns on mobile.** Public/student header uses vertical stack + pill nav to prevent text clipping (see the July 17 fix to `Student.tsx`).
3. **Tap targets ≥ 44 × 44 px.** Icon buttons in the video player and admin rail are sized to this floor.
4. **Never rely on hover.** Every hover reveal has a tap equivalent (video controls auto-appear on tap; admin tooltips have visible labels on mobile).
5. **Sticky bottom actions** on long forms (Upload publish button, draft publish/discard). Never trap the primary action above the keyboard.
6. **Sidebar drawer** closes on route change and on backdrop tap. Focus returns to the trigger.

## 3. Loading, empty, error states

Every async surface must render all four states — never just the happy path.

- **Loading:** blurred poster + shimmer (media), skeleton cards (lists), spinner ring (mutations). **Never expose the native browser media spinner** (rule migrated from Phase 3 pre-seed; see the `.kvs-shimmer` overlay in `PremiumVideoPlayer` for the reference implementation).
- **Empty:** a labelled illustration from `src/assets/**` + a one-line explanation + a single primary CTA. See `arrangements-empty.png` and Arrangements page for the pattern.
- **Error:** toast for transient failures (`use-toast`), inline text under the offending field for validation, full-page `NotFound.tsx`-style layout only for hard route errors.
- **Denied:** users without permission see a purpose-built page (`PendingApproval.tsx` for `pending_admin`, redirect to `/auth` for anonymous). Never a raw 403.

## 4. Toasts and confirmations

- Toasts (`hooks/use-toast`) surface RPC errors verbatim — do not paraphrase the Postgres message; the RPCs are written to be user-readable.
- Destructive actions (reject request, discard draft, delete arrangement) require a confirmation dialog. Use `alert-dialog` primitive, never a `window.confirm`.
- Success toasts are 3 seconds. Errors are sticky until dismissed.
- Never stack more than 3 toasts. The provider deduplicates by message.

## 5. Forms

- Fields are stacked; labels above inputs; error text below in `text-destructive text-sm`.
- Inputs use `auth-input` on auth surfaces and shadcn `<Input>` elsewhere. Both share the `--input` border token.
- Password fields use `PasswordInput` (built-in show/hide toggle). Never build a bespoke visibility toggle.
- Autocomplete: on auth surfaces, honour `autocomplete="email"`, `"current-password"`, `"new-password"`; on internal forms, disable `autocomplete` for search combos where browser history would leak between users.
- Submit buttons show a spinner and `disabled` state during the mutation. Never allow double-submit.

## 6. Data density

Two densities coexist:

- **Reader density** (Student, Home, Dashboard cards) — large type, generous spacing, one idea per viewport.
- **Sheet density** (Arrangements, ArrangementDraft, Timetable) — tabular, tight rows (~36 px), monospaced numerics, sticky header. Uses `arrangement-toolbar` / `arrangement-row` utility classes so density is consistent across the three sheet surfaces.

Do not mix densities inside a single view.

## 7. Publish / draft affordances

The Draft Arrangement System (ADR-003) has a strict UX contract:

- The published sheet MUST look identical to a directly-uploaded sheet. No "edited by" chrome is visible to teachers on `Student.tsx`. Attribution (`last_edited_by`, `edit_count`) is only visible in the admin drawer.
- The draft editor labels every change as pending and shows an unmistakable **Publish** / **Discard** pair at the bottom. Discard requires confirmation; Publish does not (the draft is already reviewed by definition).
- After publish, redirect to the Arrangements list with a success toast — never leave the user on a stale draft view.

## 8. Copy voice

- Address the teacher, not the system. "You've been signed out" > "Session invalidated".
- Prefer plain English over jargon. "Primary Administrator" > "super admin" (this is a hard rule enforced in memory).
- Sentence case for buttons and headings. No ALL CAPS except in the wordmark and the sidebar section labels.
- Numerals for schedule data (`P4`, `12A`) — never spelled out.

## 9. Iconography rules

- Only `lucide-react`. If a required glyph is missing, request one — don't inline an SVG.
- Icons in buttons are 16 px (`w-4 h-4`) for compact controls, 20 px for primary actions.
- Icon-only buttons carry an `aria-label` — no exceptions (see ACCESSIBILITY §2).

## 10. Credit line and footer marquee

- `CreditLine` renders on every public page and every admin page in a low-visual-weight slot. Version string comes from a single constant — do not hardcode in a second place.
- The footer marquee (powered-by strip) is only on the Home and Student pages. It never appears inside the admin shell — admin surfaces already carry `AdminLayout`'s own footer band.
- Logos in the marquee are monochrome-filtered SVGs at a consistent visual height. Do not add colour logos; do not add a fourth partner without a design review.

## 11. Inconsistencies discovered during Phase 3 (documented, not silently fixed)

Per the Engineering Constitution and the user's Phase 3 brief, these are recorded here and in the Phase 5 TECH_DEBT_REGISTER rather than patched in this pass:

- **Dark-mode class is wired but no palette exists.** `tailwind.config.ts` sets `darkMode: ["class"]`; no `.dark { --token: ... }` block is defined. Toggling the class today does nothing. Either delete the config line or add a real dark theme.
- **`prefers-reduced-motion` coverage is partial.** Only `.kvs-*` player animations short-circuit. Home / auth / marquee animations continue to move. See ACCESSIBILITY §5.
- **Two densities live under one component library.** `arrangement-*` and `auth-*` utility classes duplicate a few spacing values that could share a token. Not urgent — logged for a Phase 4 refactor.
- **`SiteFooter` and `AdminLayout`'s footer band both call themselves "the footer"** in nearby comments, causing occasional confusion during edits. Rename one when we next touch either file.

## 12. Cross-references

- Tokens and palettes: [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)
- Component-by-component prop contracts: [COMPONENT_LIBRARY.md](./COMPONENT_LIBRARY.md)
- Keyboard, focus, contrast: [ACCESSIBILITY.md](./ACCESSIBILITY.md)
- Draft workflow rationale: [adr/ADR-003-draft-arrangement-workflow.md](./adr/ADR-003-draft-arrangement-workflow.md)
