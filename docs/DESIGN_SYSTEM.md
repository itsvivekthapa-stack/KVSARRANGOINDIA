---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# DESIGN SYSTEM

> The visual language of KVS ARRANGO. Every value in this document is a real token in `src/index.css` or `tailwind.config.ts` — nothing is aspirational. If a component uses a colour that is not listed here, that is a bug (see §8).

## 1. Design intent

KVS ARRANGO looks like a government-school planning tool that a private product team would be proud to ship. The visual system holds three ideas in tension:

- **Institutional gravity.** Deep KVS maroon, warm ivory paper, and a serif display face communicate that this is an official arrangement register — not a consumer app.
- **Calm modernity.** Generous whitespace, single-column reading rhythm, and a restrained palette keep teachers focused on schedule data rather than chrome.
- **Purposeful contrast between surfaces.** Public/reader surfaces (Home, Student, arrangements) are warm and paper-like. Data-entry surfaces (Upload, Timetable) shift to a cool blue-lavender canvas so the input mode feels distinct from the reading mode.

This is why the system carries two parallel palettes (§2.1 and §2.2) instead of one universal theme. Both share `--foreground`, `--radius`, and the shadow scale so components remain interchangeable.

## 2. Color tokens

All colour tokens are declared as HSL triplets on `:root` and consumed via `hsl(var(--token))`. Tailwind maps them under semantic names in `tailwind.config.ts`. Components MUST reference the semantic name (`bg-primary`, `text-muted-foreground`) — never a hardcoded hex or a Tailwind literal (`bg-black`, `text-white`) except in the documented exceptions (§8).

### 2.1 Institutional palette — public + admin surfaces

| Token | HSL | Usage |
|-------|-----|-------|
| `--background` | `42 45% 96%` | Warm ivory page canvas |
| `--foreground` | `0 0% 8%` | Body ink |
| `--card` | `0 0% 100%` | Card / panel surface |
| `--card-foreground` | `0 0% 8%` | Text on card |
| `--popover` / `--popover-foreground` | `0 0% 100%` / `0 0% 8%` | Menus, dropdowns |
| `--primary` | `0 60% 32%` | Deep KVS maroon — CTAs, links, focus ring |
| `--primary-foreground` | `42 45% 97%` | Text on maroon |
| `--primary-soft` | `0 55% 95%` | Selection / hover wash |
| `--primary-glow` | `0 65% 42%` | Elevated maroon accents |
| `--accent` | `0 55% 95%` | Neutralised — soft maroon tint (was gold; see ADR note below) |
| `--accent-foreground` | `0 60% 32%` | Text on accent |
| `--secondary` | `40 25% 94%` | Warm neutral fill |
| `--muted` / `--muted-foreground` | `40 20% 94%` / `30 8% 38%` | Quiet panels + secondary text |
| `--success` / `--success-foreground` | `145 55% 32%` / `42 45% 97%` | Approvals, published states |
| `--destructive` / `--destructive-foreground` | `0 70% 45%` / `42 45% 97%` | Errors, reject / discard |
| `--saffron` | `30 95% 55%` | National-flag accent — used sparingly (footer, PM SHRI mark) |
| `--border` / `--input` / `--ring` | `36 20% 86%` / same / `0 60% 32%` | Hairlines, form outlines, focus ring |

Deliberate omissions: no `warning` / `info` tokens today. When a warning surface is needed, components combine `--destructive` (for hard errors) or `--saffron` (for advisory highlights). If we introduce a third bucket, add tokens rather than one-off hexes.

### 2.2 Upload palette — data-entry canvas

Isolated blue-lavender surface used by Upload, Timetable, and the draft editor. Present so heavy input surfaces feel distinct from ivory reading surfaces without breaking global tokens.

| Token | HSL | Usage |
|-------|-----|-------|
| `--upload-canvas` | `220 54% 97%` | Page background |
| `--upload-panel` | `0 0% 100%` | Panel |
| `--upload-field` | `220 50% 98%` | Input surface |
| `--upload-soft` / `--upload-soft-strong` | `226 65% 96%` / `225 62% 92%` | Chips, uploads-drop zone |
| `--upload-ink` | `222 35% 17%` | Body text on canvas |
| `--upload-muted` | `220 12% 43%` | Secondary text |
| `--upload-accent` | `226 67% 58%` | Primary action inside the canvas |
| `--upload-border` / `--upload-border-strong` | `222 32% 89%` / `224 34% 82%` | Hairlines |
| `--upload-on-dark` | `220 50% 98%` | Text on `--upload-accent` |

### 2.3 Sidebar palette

The admin rail runs on a near-black maroon shell with gold accents. Tokens live under `--sidebar-*` and are only consumed by `AdminLayout` and `ref-sidebar-*` component classes.

### 2.4 Dark mode

Tailwind is configured with `darkMode: ["class"]`, but **no dark palette is currently defined**. Toggling the class today produces the light theme unchanged. Documented as a known limitation (Phase 5 KNOWN_LIMITATIONS).

## 3. Typography

Google Fonts are loaded once at the top of `src/index.css`:

- **Fraunces** (500/600/700) — display serif for `h1`–`h4`; letter-spacing `-0.015em`.
- **Inter** (400/500/600/700) — body sans, with OpenType features `ss01, cv11` enabled globally.
- **Space Grotesk** and **Plus Jakarta Sans** — available but reserved for occasional numeric / marketing surfaces; do not use as body copy.
- **Archivo Black** — loaded on demand by `MaintenanceGate.tsx` for the transparent-stroke wordmark. Not part of the general system.

Body copy defaults to Inter via Tailwind's `font-sans`. Serif surfaces use `font-serif`. There is no third size ramp: use Tailwind's default text scale.

## 4. Radius, spacing, shadow

- `--radius: 0.75rem` — the single source of truth; Tailwind derives `rounded-lg`, `rounded-md`, `rounded-sm` from it.
- Spacing follows Tailwind's default 4-px scale. Containers cap at `1400px` (Tailwind container `2xl`) with a bespoke `3xl` breakpoint at `1800px` and container `1920px`, used by the arrangement grid.
- Three shadow tokens layered ivory → maroon:
  - `--shadow-sm` — hairline elevation (chips, tags)
  - `--shadow-md` (`shadow-institutional`) — default card lift
  - `--shadow-lg` (`shadow-elevated`) — hover / active card lift, softly maroon-tinted

## 5. Motion

All keyframes live in `tailwind.config.ts` or `src/index.css`. Do not add ad-hoc `@keyframes` in components.

- **Global (Tailwind):** `fade-in`, `fade-up`, `fade-up-sm`, `scale-in`, `shimmer`, `marquee`, `accordion-*`.
- **Player (`.kvs-*`):** `kvsPop`, `kvsShimmer`, `kvsDot`, `kvsSkip`, `kvsHueDrift`, `kvsSheen`, `kvsPulse` — hardware-accelerated, scoped to `PremiumVideoPlayer`.
- **Home / Auth surfaces:** `mintFloat`, `mintRise`, `homeTechMarquee`, `authFadeSwap`, `authFloat`, `fadeInUp` — page-scoped, do not reuse elsewhere without adding the class to `@layer components`.

`prefers-reduced-motion: reduce` is honoured by the player family (all `.kvs-*` animations short-circuit to `none`). It is **not yet honoured** by the home / auth animations — logged in ACCESSIBILITY §5 and TECH_DEBT (Phase 5).

## 6. Component-level utility classes

Component-shaped utilities live under `@layer components` in `src/index.css`. They exist so the same visual pattern is drawn identically everywhere.

| Class | Purpose |
|-------|---------|
| `institutional-card` | Standard card surface (`bg-card` + border + `shadow-md`) |
| `aura-hover` | Card hover: soft white lift, ring, translateY(-1px) |
| `lift` / `lift-hover` | Hover elevation on interactive surfaces |
| `glass-header` | Frosted ivory header (used by SiteHeader + AdminLayout topbar) |
| `dotted-bg` | Radial-dot ivory background (used behind hero surfaces) |
| `footer-band` | Maroon gradient footer strip |
| `kvs-logo-tile` | Cream tile that carries the KVS emblem on maroon |
| `ref-sidebar-*` | Admin rail (shell, slot, active slot, avatar, badge dot) |
| `upload-*` | Upload / Timetable / draft canvas primitives |
| `auth-*` | Auth-shell primitives (panel, form, field, divider, social row) |
| `arrangement-toolbar` / `arrangement-row` | Arrangement sheet primitives |
| `focus-ring` | Standard focus-visible ring (see ACCESSIBILITY §3) |
| `press` | Subtle press-scale on click (`active:scale-[0.98]`) |
| `fade-in-up` | Entrance animation for stacked content |

Any new pattern used in two or more places MUST graduate to a class here.

## 7. Iconography, imagery, brand marks

- **Icons:** `lucide-react` only. Match stroke to text colour via `currentColor`; never colour icons with hex.
- **Illustrations:** stored under `src/assets/**` and referenced via `.asset.json` pointers to the Lovable CDN (`.url`). Never `import` a raw `.png` — build will fail (see the `tutorial-poster` incident logged in chat history).
- **Brand marks:** PM SHRI + KVS emblem + ARRANGO wordmark appear together as a triad on public surfaces (Home, Student, footer). Order is always **PM SHRI → KVS → ARRANGO**, left-to-right. See `SiteHeader.tsx` / `Student.tsx` for the reference layout.

## 8. Documented exceptions to "no hardcoded colours"

The rule stands: **never** hardcode `bg-black`, `text-white`, `bg-[#...]`, or `text-[#...]` in application code. Two areas legitimately break the rule and must not be "cleaned up" by refactor:

1. **`PremiumVideoPlayer.tsx`** — the player draws video chrome (buttons, tooltip bubble, timeline scrubber, big-play button). Video chrome is universally black+white regardless of app theme; making it themable would harm legibility over arbitrary video frames. Treat the player as a self-contained visual island.
2. **shadcn primitives** that ship with `bg-black/80` overlays (`sheet.tsx`, `alert-dialog.tsx`). These are vendored from shadcn/ui and intentionally left untouched so future updates apply cleanly. If we ever fork them, migrate to `bg-foreground/80`.

Anything else that uses raw black/white/hex is a bug — fix at the source, do not add a third exception without an ADR.

## 9. Anti-patterns (rejected — do not reintroduce)

- **Purple/indigo gradients on white.** Rejected during the mint-theme redesign. The palette is maroon + ivory + saffron accents, not "generic SaaS".
- **Inter for headings.** Rejected. Headings are always Fraunces.
- **Yellow radix highlights.** Overridden globally in `index.css` §149-155. Selected radix items render with `--primary-soft` fill, never yellow.
- **Native browser media spinners.** Rejected. All media loading uses a blurred poster + `.kvs-shimmer` fade-in (parked rule, will land in UI_UX_GUIDELINES when Phase 3 ships — that's this doc set).

## 10. Cross-references

- Table-level structural rules: [UI_UX_GUIDELINES.md](./UI_UX_GUIDELINES.md).
- Component catalogue with prop contracts: [COMPONENT_LIBRARY.md](./COMPONENT_LIBRARY.md).
- Focus, keyboard, contrast, reduced-motion posture: [ACCESSIBILITY.md](./ACCESSIBILITY.md).
- Overarching rule that colours must be tokens, not hexes: [ENGINEERING_CONSTITUTION.md](./ENGINEERING_CONSTITUTION.md).
