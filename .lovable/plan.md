# Plan

## 1. Square cards so the fan spreads (no more cone)

`**src/pages/Index.tsx**` — `RoleCard`: replace `height: 180px` with `aspect-square` so each card is square. Grid + gaps unchanged.

## 2. Canvas fills the whole card + bigger label

`**src/components/AnimatedFanCard.tsx**`:

- Canvas now spans full card (`inset: 0`, height 100%) instead of bottom 65%, so 70 quad-bezier lines fan edge-to-edge like the reference.
- Same geometry/colors/fade mask. Resize logic uses full card height.
- Label = single bold heading top-left ("Student" / "Admin"), styled like the reference: font-weight 700, font-size ~1.4rem, color `#111`, padding `26px 0 0 26px`. No subtitle.

## 3. Pure white background

- Read `src/index.css` to find the cream tint source (likely `--background` token or `.dotted-bg`).
- On `src/pages/Index.tsx` and `src/pages/Student.tsx`: change root wrapper from `bg-background` to `bg-white` and remove `dotted-bg` from the `<main>` so the page is pure white. Admin pages untouched.
- Cards already paint `#ffffff` per frame on the canvas; the wrapper `<Link>` gets `bg-white` so the non-canvas area is also pure white.

## Untouched

SiteHeader, SiteFooter, logos, h1, subtitle, admin pages, routing, backend.  
  
bro i dont need fans bro i ened waves pls see teh imaeg carefull i need liek that exactly

&nbsp;