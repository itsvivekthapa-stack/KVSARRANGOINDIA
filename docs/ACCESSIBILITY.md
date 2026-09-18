---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ACCESSIBILITY

> KVS ARRANGO's accessibility posture, measured against WCAG 2.1 AA. Reflects the codebase as it stands on 2026-07-19. Nothing here is aspirational — where the app falls short, it is called out with a Finding tag and mirrored in the Phase 5 TECH_DEBT_REGISTER.

## 1. Target

- **WCAG 2.1 Level AA** for public and admin surfaces.
- **Physical accessibility rule (project-specific):** `MS. BHARTI PANDEY (TGT SCIENCE)` has a leg disability. The arrangement generator applies a hard penalty against upper-floor rooms and excludes `G13` for her; see [ARRANGEMENT_ENGINE.md](./ARRANGEMENT_ENGINE.md). This is a first-class accessibility requirement of the domain, not just of the UI.

## 2. Semantic structure

- Every page has exactly one `<h1>` (page title). Sub-sections use `<h2>` / `<h3>`. Verified by inspection of `Index.tsx`, `Student.tsx`, `Auth.tsx`, and every admin page.
- Landmarks: `<header>`, `<main>`, `<nav>`, `<footer>` are used in the public shell. The admin shell uses `<nav aria-label="Primary">` for the rail and `<main>` for the content region.
- Buttons vs links: mutations use `<button>`; navigation uses `<Link>` / `NavLink`. There are no click-handlers on `<div>` in interactive positions.
- Every form control has a `<label>` — either wrapping or connected via `htmlFor` / `id`. Auth fields use `auth-field-label`; admin forms use shadcn `<Label>`.
- **Icon-only buttons carry `aria-label`.** Enforced in `PremiumVideoPlayer` for every control; verified for admin rail buttons and mobile menu triggers. **Finding A1:** the arrangement sheet's inline "edit cell" pencil buttons currently rely on visible label proximity rather than an explicit `aria-label`. Add one.

## 3. Focus management

- Focus ring is a single utility, `.focus-ring`, driven by `--ring`. Do not remove or override with `outline-none` unless immediately replaced by `focus-visible:ring-*`.
- Radix primitives (dialog, dropdown, popover) are used unmodified — focus trap, restore-focus-on-close, and Escape-to-dismiss come for free.
- `MaintenanceGate` traps focus inside its dialog when active.
- **Finding A2:** the admin sidebar drawer on mobile does not currently return focus to its trigger button on close. Radix's Sheet is used elsewhere and does — the admin rail uses a custom drawer implementation that pre-dates the shadcn migration. Migrate to `Sheet`.

## 4. Keyboard support

The following keyboard contracts are guaranteed:

### Global
- `Tab` / `Shift+Tab` — traverse in DOM order. Skip-link is **not** present today (**Finding A3**).
- `Escape` — closes any open dialog, drawer, dropdown, or popover.

### `PremiumVideoPlayer`
| Key | Action |
|-----|--------|
| `Space` / `k` | Play / pause |
| `←` / `→` | Skip ±5 s |
| `j` / `l` | Skip ±10 s |
| `f` | Toggle fullscreen |
| `m` | Toggle mute |
| `↑` / `↓` | Volume ±5% |
| `p` | Toggle Picture-in-Picture |

Shortcuts are suppressed while focus is inside an `<input>`, `<textarea>`, or contenteditable element, so typing in unrelated forms cannot trigger playback commands.

### Admin sheet editing
- `Tab` moves between editable cells in row order.
- `Enter` commits and moves down; `Escape` reverts the current cell.

## 5. Motion & vestibular safety

- The player family respects `prefers-reduced-motion: reduce` (see `src/index.css:1099-1102`). All `.kvs-*` animations short-circuit to `none`.
- **Finding A4 (documented, not yet fixed):** the Home / Auth / footer-marquee animations (`mintFloat`, `mintRise`, `homeTechMarquee`, `authFloat`, `animate-marquee`) do **not** honour `prefers-reduced-motion`. Users with vestibular sensitivity will still see continuous motion on the landing pages. Add a global `@media (prefers-reduced-motion: reduce)` override that pauses these animations. Escalated to Phase 5 TECH_DEBT.

## 6. Colour contrast

Verified pairings against WCAG AA (4.5:1 for body, 3:1 for large text ≥18 px semibold):

| Foreground | Background | Ratio | Pass |
|------------|------------|-------|------|
| `--foreground` (0 0% 8%) | `--background` (42 45% 96%) | ~17:1 | ✅ AAA |
| `--primary-foreground` (42 45% 97%) | `--primary` (0 60% 32%) | ~8.7:1 | ✅ AAA |
| `--muted-foreground` (30 8% 38%) | `--background` | ~5.2:1 | ✅ AA |
| `--upload-muted` (220 12% 43%) | `--upload-canvas` (220 54% 97%) | ~5.0:1 | ✅ AA |
| `--sidebar-foreground` (42 40% 94%) | `--sidebar-background` (0 40% 8%) | ~13:1 | ✅ AAA |
| `--destructive-foreground` on `--destructive` | | ~5.6:1 | ✅ AA |

- **Finding A5:** `--saffron` (30 95% 55%) on ivory background is ~2.9:1 — **fails AA for body text**. Currently used only as a decorative accent bar / brand highlight, not for reading text. Preserve that constraint: never place body copy on saffron and never place saffron text on ivory.

## 7. Alt text and imagery

- Illustrations use descriptive `alt` where they convey meaning; decorative illustrations use `alt=""` so screen readers skip them.
- The KVS emblem and PM SHRI badge are labelled explicitly (`alt="Kendriya Vidyalaya Sangathan emblem"`, `alt="PM SHRI Schools"`).
- **Finding A6:** several dashboard hero illustrations under `src/assets/dashboard-*` are imported with generic `alt="Dashboard illustration"`. Improve or set `alt=""` if purely decorative.

## 8. Screen-reader-specific behaviour

- Toast notifications render into a Radix `Toast` region with `role="status"` and `aria-live="polite"` (courtesy of `hooks/use-toast`). RPC errors are therefore announced.
- Loading states use visible copy — never a lone spinner. Screen readers announce the copy; sighted users see the spinner.
- The arrangement sheet uses a real `<table>` with `<thead>` and `<th scope="col">` so screen readers announce column context on each cell.

## 9. Media accessibility

- The tutorial video does **not** currently ship captions or a transcript. **Finding A7:** WCAG 2.1 AA requires captions for prerecorded audio content. Add a `.vtt` track uploaded alongside the video, and expose a captions toggle in `PremiumVideoPlayer`. Escalated to Phase 5.
- Autoplay is off. The player starts paused with the big-play affordance.

## 10. Findings summary (audit pass, 2026-07-19)

| ID | Severity | Description | Escalated to |
|----|----------|-------------|--------------|
| A1 | Low | Sheet edit pencil buttons lack `aria-label` | TECH_DEBT / hygiene sprint |
| A2 | Medium | Admin mobile drawer does not restore focus | TECH_DEBT (Phase 4 refactor to Sheet) |
| A3 | Medium | No skip-to-content link on public shell | TECH_DEBT (add before Phase 4 close) |
| A4 | Medium | Home/auth/marquee ignore `prefers-reduced-motion` | TECH_DEBT (Phase 5) |
| A5 | Info | Saffron token fails AA on ivory — decorative-only rule to preserve | DESIGN_SYSTEM §8 |
| A6 | Low | Generic alt text on dashboard illustrations | Hygiene sprint |
| A7 | High | Tutorial video lacks captions | KNOWN_LIMITATIONS + Phase 5 roadmap |

**Zero findings were silently fixed in this pass**, per the Engineering Constitution.

## 11. Cross-references

- Reduced-motion overrides live where the animations live: [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) §5.
- Focus-ring token: [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) §2.1.
- Layout & landmark rules: [UI_UX_GUIDELINES.md](./UI_UX_GUIDELINES.md) §1.
- Bharti Pandey accessibility rule in the domain layer: [ARRANGEMENT_ENGINE.md](./ARRANGEMENT_ENGINE.md).
