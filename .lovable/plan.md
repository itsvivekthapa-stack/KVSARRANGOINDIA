# Pre-Launch Polish & Fixes

Single-pass update covering all 6 areas. Stays within ~5 credits by batching edits and reusing existing patterns.

## 1. Sidebar Fixes (`AdminLayout.tsx`)

- **Logo white border**: KVS logo JPG has a white background. Replace the `bg-white` wrapper tile with a transparent container; apply CSS `mix-blend-mode: multiply` + slight `filter` so the maroon shows through. (Or: regenerate the asset as PNG with transparent bg via a quick image processing step.) Simplest reliable fix → drop the white tile entirely, render the logo at `h-14 w-14` with `mix-blend-multiply` on the maroon sidebar.
- **Title cut off**: Replace single-line `"PM SHRI KVS …"` with a 3-line stacked layout:
  - Line 1: `PM SHRI KVS NO. 2` (font-serif, text-sm, semibold)
  - Line 2: `Delhi Cantt` (text-xs)
  - Line 3: `Shift II` (text-[10px] uppercase tracking-wider, muted)
- Remove `truncate`, allow wrapping, give the text column `min-w-0 flex-1`.
- Apply same 3-line treatment to mobile admin top bar and `SiteHeader`.

## 2. Mobile Responsiveness (`ArrangoGen.tsx`, `Dashboard.tsx`, etc.)

- **Attendance card header**: change `flex-wrap` row to stack on `<sm`. Search input becomes `w-full sm:w-56`. "Mark all present" becomes full-width button on mobile.
- **Attendance table**: wrap in `overflow-x-auto` with `min-w-[640px]` inner table so it scrolls horizontally instead of breaking page layout. Reduce padding on mobile.
- **Generate button row**: on mobile, stack into a 2-col grid (`grid grid-cols-2 sm:flex`). Primary "Generate" spans 2 cols.
- **Page padding**: ensure `AdminLayout` main has `px-4 sm:px-6` and `pb-24` on mobile to clear sticky bottom elements; remove any `min-w` causing horizontal overflow.
- Audit Dashboard, Upload, Arrangements, Admins, Profile pages for same overflow patterns and fix.

## 3. Arrangement Scheduling System

### Database

Add columns to `arrangements` table:

- `scheduled_publish_at timestamptz null`
- `status text` enum-like: `draft | scheduled | published`
- Index on `(status, scheduled_publish_at)`.

RLS update: student-facing select policy → only show rows where `status='published' OR (status='scheduled' AND scheduled_publish_at <= now())`.

### Admin Upload UI (`Upload.tsx` + `ArrangoGen.tsx`)

Add a "Publish options" section:

- Radio: **Publish now** / **Schedule for later**
- If scheduled: Date picker + Time picker (HH:MM, 24h)
- Save writes `status='scheduled'` + `scheduled_publish_at`.
- Show scheduled badge with edit/cancel buttons on existing arrangements list.

### Auto-publish

Add Supabase cron (`pg_cron` + `pg_net`) running every minute to flip `scheduled` → `published` when `scheduled_publish_at <= now()`. Client-side guard also filters by time so even without cron the student view stays correct.

### Student View (`Student.tsx`)

- Show currently published arrangement as today.
- Below it, "Upcoming" section listing scheduled arrangements with: date, countdown (`releases in 2h 14m`), "Available at HH:MM" pill.
- Live countdown via `setInterval(1000)` for the nearest one.

## 4. Email Branding (no images, no Pro)

Use `scaffold_auth_email_templates` only if a domain is configured. If `no_email_domain` → skip scaffolding (per user: no Lovable Pro). Instead, customize what we *can* control:

- Update Supabase Auth default email templates via `supabase--configure_auth` template strings (HTML email templates accept plain HTML/CSS). Apply:
  - Maroon header band (`#7a1f2b`) with serif "PM SHRI KVS No. 2 DELHI CANTT — Shift II"
  - Subtitle "Daily Teacher Arrangement Portal"
  - Body in Georgia/serif on cream `#faf7f2`
  - Maroon CTA button with rounded corners
  - Footer: "Sent by KVS Arrango · Do not reply"
  - Color palette matches app tokens

These are CSS-only, no external images, no SMTP required.

## 5. Motion & Micro-interactions

Lightweight, GPU-friendly only:

- **Sticky header**: already has glass; add smooth `transition-[background,backdrop-filter,box-shadow] duration-300 ease-out` and subtle slide-down on scroll-show using `translate-y` already in code — verify timing is 250ms.
- **Page transitions**: wrap admin routes in a simple `<div className="animate-fade-in">` (already exists), add `motion-safe:animate-fade-in-up` utility (10px translate, 300ms).
- **Cards**: add `.lift-hover` (already defined) to all `Card` instances on Dashboard/Arrangements.
- **Buttons**: add `active:scale-[0.98] transition-transform` globally via Button variant.
- **Table rows**: stagger fade-in on first mount using CSS `animation-delay` per index (cap at 8 rows then no delay).
- **Mobile sidebar**: ensure Sheet uses default Radix slide; verify duration 250ms.
- **Skeleton loaders**: add to Dashboard summary cards and arrangements list while data loads.

All animations gated by `motion-safe:` for accessibility.

## 6. Fuzzy Teacher Search ("Did you mean?")

In `ArrangoGen.tsx` attendance search:

- Add lightweight Levenshtein/Jaro-Winkler scoring inline (no new dep — ~30 lines).
- If exact substring match yields 0 results but fuzzy score finds candidates within distance ≤ 3:
  - Show "No exact match. Did you mean **Ms. Garima Mehta**?" chip below input
  - Click chip → sets query to that name and filters
- Also apply to any other teacher-name search (Admins page).

## 7. Final QA Pass

- Test viewports: 360, 414, 768, 1024, 1440.
- Verify no horizontal scroll anywhere.
- Verify favicon, sticky headers, logo blending, scheduled flow end-to-end.
- Run `supabase--linter` after migration.

## Technical Details

**Files edited:**

- `src/components/AdminLayout.tsx`, `src/components/SiteHeader.tsx`
- `src/pages/admin/{ArrangoGen,Upload,Arrangements,Dashboard,Admins,Profile}.tsx`
- `src/pages/Student.tsx`
- `src/components/ui/button.tsx` (active scale)
- `src/index.css` (fade-in-up keyframe, sidebar logo blend class)
- `src/lib/fuzzy.ts` (new — small string-distance helper)

**Migration:** add `scheduled_publish_at`, `status` columns to `arrangements`; update RLS select policy; create `pg_cron` job for auto-publish.

**Auth emails:** via `supabase--configure_auth` template HTML overrides (no edge function, no domain, no Pro required).

**Out of scope:** image-based email branding, multi-language emails, full e2e tests.

```text
Credit budget:
  Migration + RLS + cron       ~0.6
  Sidebar + logo blend         ~0.3
  Mobile responsiveness sweep  ~1.2
  Scheduling UI (admin+student) ~1.5
  Email template HTML          ~0.5
  Motion + fuzzy search        ~0.6
  QA + polish                  ~0.3
  Total                        ~5.0
```

And is last who web app so be fully ready to launch no any bug or error or anykind of things at all, and this has to feel smooth not lag  and also everywhere otion animated