# Final Pre-Launch Precision Pass

Scope: logo sizing, Android maskable icon fix, cache-bust, version bump. No backend, auth, routing, or business logic touched.

## 1. `src/components/SiteHeader.tsx` — ARRANGO header wordmark

On the wordmark `<img>` (currently `className="h-9 sm:h-10 lg:h-11 w-auto object-contain select-none no-save"`), replace size classes with absolute widths:

```
w-[140px] sm:w-[160px] lg:w-[180px] h-auto object-contain select-none no-save
```

All `h-*` classes removed; width drives sizing, height auto-derives from aspect ratio.

## 2. `src/pages/Index.tsx` — KVS + PM SHRI hero combined logo

On the combined-logo `<img>` (currently `h-24 sm:h-28 lg:h-32 w-auto object-contain ...`), replace size classes with:

```
w-[180px] sm:w-[240px] lg:w-[300px] h-auto object-contain ...
```

All `h-*` classes removed. All other attributes (alt, animation, fetchPriority, decoding, draggable) preserved.

## 3. `public/arrango-icon-maskable-512.png` — full-bleed regeneration

Regenerate this single file (no other icon files touched) using `imagegen--generate_image` with the attached `SITE_ICON_.png` as visual reference:

- 512 × 512 PNG
- Cream `#F5EFE1` background
- ARRANGO icon mark (navy parallelogram with white ring) filling the canvas **edge-to-edge**, no inner padding, no safe-zone border
- Saved to `public/arrango-icon-maskable-512.png` (overwrite)

This fixes Android's double safe-zone shrink (our 80% inner mark + Android's 70% mask = tiny mark in navy blob). Manifest entry unchanged.

## 4. `index.html` — cache-bust bump

Replace `?v=6` with `?v=7` on all four favicon / apple-touch-icon links (lines 45, 46, 47, 49). No other head changes.

## 5. `src/components/CreditLine.tsx` — version bump to 1.0.3

Update three strings (line 58, 60, 63):

- `aria-label="KVS Arrango version 1.0.3"`
- `KVS Arrango · v1.0.3`
- Tooltip: Genesis Build • 1.0.3

## Files touched

1. `src/components/SiteHeader.tsx`
2. `src/pages/Index.tsx`
3. `public/arrango-icon-maskable-512.png` (regenerated)
4. `index.html`
5. `src/components/CreditLine.tsx`

## Not touched

Firebase config, Supabase, auth, routing, generator, admin/student logic, SiteFooter, other icon files (`favicon.png`, `arrango-icon-192.png`, `arrango-icon-512.png`, `apple-touch-icon.png`), manifest, robots.txt, sitemap.xml.

&nbsp;

&nbsp;

&nbsp;

Diagnosed logo sizing oscillation and Android icon contrast root cause

Diagnosed logo sizing oscillation and Android icon contrast root cause

Let me look closely at the actual pixel dimensions in your screenshots and diagnose the icon issue precisely before writing anything.

Diagnosed logo sizing oscillation and icon rendering issues, formulated precise fix

Diagnosed logo sizing oscillation and icon rendering issues, formulated precise fix

Found it. That WhatsApp screenshot is the smoking gun — and it confirms a very specific bug. Let me explain both issues clearly, then give you the one prompt.

Issue 1: Why the logo went from "too small" → "too big"

Both previous fixes used relative Tailwind height classes (h-24, h-32, etc.) with no fixed reference point — so Lovable was essentially guessing each time, overcorrecting in the opposite direction. The fix this time: give Lovable exact pixel widths, not relative classes. No more guessing.

From measuring your screenshot directly: the hero KVS+PM SHRI logo currently spans ~67% of the page width — that's genuinely huge. The header ARRANGO logo is also on the large side. Both need fixed, absolute sizing.

Issue 2: The navy circle (root cause found)

That WhatsApp image is your maskable PWA icon, masked into a circle by Android. Here's what's happening:

The maskable icon file has the actual ARRANGO icon mark shrunk down to ~80% and placed on a navy background border (to create a "safe zone"). But Android ALSO applies its own ~70% safe-zone shrink on top of whatever image you give it. So the icon gets shrunk twice — once by us, once by Android — resulting in a tiny icon mark floating in a sea of navy.

The fix: the maskable icon should be full-bleed — the icon mark filling the entire 512×512 edge-to-edge with NO pre-applied padding or border. Let Android do the safe-zone shrinking itself (that's what it's designed to do).

One Final Prompt — Copy and paste this entire thing into Lovable

Attach SITE_ICON_.png (the ARRANGO icon mark) when sending — Lovable will need it as reference for Part B.

This is the final precision pass before official school launch. Two parts. Read both fully before starting. Do not touch Firebase, Supabase, auth, routing, database, admin/student logic, or any file not named below.

PART A — Fix logo sizing with exact, absolute values (not relative classes)

Important context: previous attempts used Tailwind's relative height scale (h-24, h-32, h-36, etc.) without a fixed reference, causing the logo to swing from too small to too big. This time, use the exact pixel values below using Tailwind arbitrary value syntax (w-[XXXpx]). Do not substitute with h-20, h-24, h-32 or any other scale value — use the bracket syntax exactly as written. Control size by width, with h-auto, so the image's natural aspect ratio determines height automatically — this avoids stretching or distortion regardless of the image's current dimensions.

File 1 — src/components/SiteHeader.tsx (ARRANGO header logo)

Find the <img> element rendering the ARRANGO wordmark. Replace its sizing classes entirely with:

w-[140px] sm:w-[160px] lg:w-[180px] h-auto

Remove any existing h-* classes (e.g. h-9, h-10, h-11, h-14, h-16 — whatever is currently there) so there's no conflict between width and height constraints. Keep object-contain if present.

File 2 — src/pages/Index.tsx (KVS + PM SHRI combined hero logo)

Find the <img> element rendering kvs-pmshri-combined.png. Replace its sizing classes entirely with:

w-[180px] sm:w-[240px] lg:w-[300px] h-auto

Again, remove any existing h-* classes entirely (h-24, h-28, h-32, h-36, h-40, etc.) — width with h-auto is the only sizing control now. Keep object-contain if present.

Do not edit any image files in this part — the images were already cropped correctly in a previous pass. Only the display-size classes need to change.

PART B — Fix the Android/PWA icon (the "navy circle" bug)

Root cause: public/arrango-icon-maskable-512.png currently has the ARRANGO icon mark shrunk to roughly 80% of the canvas with a navy border/safe-zone added around it. Android's adaptive icon system also applies its own ~70% safe-zone shrink to whatever maskable icon it's given. The result: the icon gets shrunk twice, leaving a tiny icon mark inside a large solid navy circle on home screens and install prompts — exactly what's shown in the attached screenshot.

The fix: regenerate public/arrango-icon-maskable-512.png as a full-bleed icon — the ARRANGO icon mark (the navy parallelogram/diamond shape with the white ring, from the attached SITE_ICON_.png) filling the entire 512×512 canvas edge-to-edge, on a cream #F5EFE1 background (not navy). Do not add any extra border, padding, or safe-zone shrinking — Android applies its own. This image can be visually similar or identical to public/arrango-icon-512.png (the regular "any" purpose icon) — both should be full-bleed cream + icon mark, just at the correct 512×512 size for maskable purpose.

After regenerating, the manifest entry for this icon stays the same:

json

{

  "src": "/arrango-icon-maskable-512.png",

  "sizes": "512x512",

  "type": "image/png",

  "purpose": "maskable"

}

Also bump the cache-bust version in index.html: change every ?v=6 on the favicon and apple-touch-icon link tags to ?v=7, so devices that already cached the broken icon fetch the corrected one.

Do not modify favicon.png, arrango-icon-192.png, arrango-icon-512.png, or apple-touch-icon.png — only arrango-icon-maskable-512.png needs regenerating, since only the "maskable" purpose triggers Android's extra safe-zone shrink.

Why this approach won't oscillate again

Part A uses fixed pixel widths instead of relative scale jumps — there's no "increase/decrease from current" ambiguity, so there's nothing to overshoot. Part B removes a double-shrink rather than adjusting a single shrink value, which is the actual structural bug, not a sizing tweak.

Completion checklist — reply with this filled in

[ ] SiteHeader.tsx logo: w-[140px] sm:w-[160px] lg:w-[180px] h-auto (all h-* classes removed)

[ ] Index.tsx hero logo: w-[180px] sm:w-[240px] lg:w-[300px] h-auto (all h-* classes removed)

[ ] arrango-icon-maskable-512.png regenerated: full-bleed icon mark on cream bg, no border/padding

[ ] index.html: ?v=6 → ?v=7 on all favicon/apple-touch-icon links

[ ] No other icon files touched

[ ] No Firebase/Supabase/auth/routing/data files touched

[ ] npm run build completes with zero errors

After this deploys: on Android, uninstall the PWA if it's currently installed, clear the browser's site data for [kvsarrango.web.app](http://kvsarrango.web.app) (or just wait — the ?v=7 bump forces a fresh fetch), then revisit the site and re-add to home screen. The new icon should show the full ARRANGO mark clearly inside whatever shape your launcher uses (circle, squircle, rounded square) — no more solid navy blob.

That's everything. Good luck with the launch! 🎓 

And also Update the version to 1.0.3