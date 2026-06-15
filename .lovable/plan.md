# Plan: Sunrise-Fan Animated Cards

Replace only the inner content of the STUDENT and ADMIN cards on `/` (homepage). Keep the existing grid, card outer size, page header, logos, school name, subtitle, footer, and animations untouched. The two `RoleCard` instances are the only elements changed.

## What changes

**File:** `src/pages/Index.tsx`

- Remove the `icon` and `ArrowUpRight` from each `RoleCard` (keep only the label).
- Replace `RoleCard`'s internal body with an `AnimatedFanCard` that renders:
  - The label `"STUDENT"` / `"ADMIN"` positioned top-left of the card (font-weight 700, letter-spacing 0.18em, font-size ~1.05rem, color = current foreground/`#1a1a1a`).
  - A `<canvas>` absolutely positioned in the bottom 65% of the card, `pointer-events: none`, drawing the 70-line sunrise fan.
- Keep the outer `<Link>` wrapper, its existing classes (`institutional-card aura-hover`, padding, focus-ring, `block`), the grid (`grid sm:grid-cols-2 gap-4 sm:gap-6 max-w-3xl mx-auto mt-10 sm:mt-14`), and the staggered `animate-fade-up` wrappers. Card outer dimensions unchanged.
- Drop the now-unused `GraduationCap`, `ShieldCheck`, `ArrowUpRight` imports.

**New file:** `src/components/AnimatedFanCard.tsx`

- Reusable component, props: `{ label: string }`.
- Refs: `canvasRef`, `containerRef`, `rafRef`, `hoverRef` (boolean), `opacityRef` (number, default 0.5), `logicalWRef`, `logicalHRef`, `startTimeRef`.
- `useEffect` on mount:
  - `ResizeObserver` on container → resize canvas with `devicePixelRatio`, store logical w/h, `ctx.scale(dpr, dpr)`.
  - Animation loop via `requestAnimationFrame`, wrapped in `try/catch`; null-check `ctx`.
  - Each frame:
    1. Fill canvas with `#ffffff`.
    2. Lerp `opacityRef` toward target (1.0 hover, 0.5 idle) by factor 0.08.
    3. `ctx.globalAlpha = opacityRef`.
    4. For `i = 0..69`: compute color via piecewise lerp through the 6 hex anchors (#2dcfb3 → #78d97a → #c8e64a → #f0e040 → #f5a623 → #f8c06a using index breakpoints 0/17/34/47/58/69); draw quadratic bezier from `(w/2, h+5)` to `((i/69)*w, 0)` with control point `cpY = (start+end)/2 - 60 + sin(t*0.75 + i*0.14) * 32`; `lineWidth = 0.85`, `lineCap = 'round'`, `globalAlpha *= 0.78` baseline.
    5. Reset `globalAlpha = 1`; overlay top-fade gradient (white 1 → 0.4 → 0) over top 50% of canvas.
  - Cleanup: `cancelAnimationFrame`, disconnect observer.
- Hover handlers on container: `onMouseEnter`/`onMouseLeave` flip `hoverRef`. On touch (`onTouchStart`): set hover true for 1.5s then false.
- Container styles: `position: relative`, `overflow: hidden`, `height: 100%` (so it fills the existing `RoleCard` link area). Label is `position: absolute; top: 0; left: 0; padding: 26px 0 0 26px`.
- Canvas: `position: absolute; left: 0; bottom: 0; width: 100%; height: 65%; pointer-events: none`.

## What stays untouched

`SiteHeader`, `SiteFooter`, combined logo, h1, subtitle, grid layout, card outer wrapper sizing, all routing, all backend code, all other pages.

## Notes / decisions

- The card outer size is intentionally kept as it currently is (per "card size will be same as old one"). The 320px fixed-height spec from the long brief is overridden by your explicit "keep the EXACT card size" instruction at the top.
- No new dependencies.
- No icons, arrows, or subtitles inside the cards — label only.

## Self-check before shipping

DPR sharpness, RAF cleanup, ctx null-check, try/catch wrap, ResizeObserver disconnect, no `setInterval`, hover lerp smooth, touch tap toggles 1.5s, top fade visible, colors interpolate teal→peach, no console logs, no unused imports.  
  
  
  
  
  


TASK: Replace ONLY the inner content of the Student and Admin cards. Keep the EXACT card size, grid layout, spacing, breakpoints, and entire page structure 100% identical to current. Do not resize or reposition anything. Only what's INSIDE the cards changes. Everything outside stays untouched. ════════════════════════════════════════ PIXEL-PERFECT ANIMATION — EXACT COPY ════════════════════════════════════════ Recreate this animation with zero deviation. No approximations. The animation is a fan of 70 ultra-thin curved lines all radiating from ONE single focal point at the bottom-center of the card, spreading upward to fill the full card width at the top — exactly like a sunrise burst or aurora fan. ── LINE GEOMETRY (exact) ── All 70 lines share one start point: startX = canvasLogicalWidth / 2 startY = canvasLogicalHeight + 5 Each line ends at an evenly spaced point along the top edge: endX[i] = (i / 69) * canvasLogicalWidth endY[i] = 0 Each line is a QUADRATIC BEZIER with one control point: cpX = (startX + endX[i]) / 2 cpY = (startY + endY[i]) / 2 - 60 + Math.sin(time * 0.75 + i * 0.14) * 32 (time = performance.now() / 1000) This produces organic rippling: lines gently oscillate, each slightly out of phase from its neighbor, creating a continuous flowing wave across the fan. ── LINE STYLE (exact) ── strokeStyle: interpolated color (see below) lineWidth: 0.85 globalAlpha: 0.78 lineCap: 'round' No fill — stroke only ── LINE COLORS (exact horizontal gradient across all 70 lines) ── Interpolate RGB linearly between these anchors by line index: Index 0 → #2dcfb3 (deep teal) Index 17 → #78d97a (teal-green) Index 34 → #c8e64a (yellow-green) Index 47 → #f0e040 (bright yellow) Index 58 → #f5a623 (orange) Index 69 → #f8c06a (warm peach) Smoothly interpolate R, G, B values between each pair of anchors for all intermediate indices. Do not use CSS gradients for this — compute per-line hex color in JS. ── FADE MASK (exact) ── After drawing all lines, overlay this gradient rectangle on top: gradient = createLinearGradient(0, 0, 0, logicalH * 0.50) gradient.addColorStop(0.00, 'rgba(255,255,255,1.0)') gradient.addColorStop(0.60, 'rgba(255,255,255,0.4)') gradient.addColorStop(1.00, 'rgba(255,255,255,0.0)') ctx.fillStyle = gradient ctx.fillRect(0, 0, logicalW, logicalH * 0.50) This dissolves the lines into white naturally at the top of the card. ── ANIMATION TIMING ── time via: performance.now() / 1000 Full wave cycle: ~5 seconds Runs continuously from mount, no ease-in 60fps via requestAnimationFrame ════════════════════════════════════════ CANVAS SETUP ════════════════════════════════════════ Canvas is FULL CARD size — position absolute, inset 0, width 100%, height 100%, pointer-events none. Card container: position relative, overflow hidden. The canvas draws its own white background each frame: ctx.fillStyle = '#ffffff' ctx.fillRect(0, 0, logicalW, logicalH) HiDPI / Retina — apply EVERY time canvas is sized: const dpr = window.devicePixelRatio || 1 canvas.width = rect.width * dpr canvas.height = rect.height * dpr canvas.style.width = rect.width + 'px' canvas.style.height = rect.height + 'px' ctx.scale(dpr, dpr) logicalW = rect.width ← store in ref logicalH = rect.height ← store in ref ════════════════════════════════════════ TEXT — CENTERED + REFLECTS ANIMATION ════════════════════════════════════════ Text must be centered perfectly: both horizontally AND vertically on the card. position: absolute top: 50% left: 50% transform: translate(-50%, -50%) z-index: 10 user-select: none Keep EXACT IMPORTANT: Before writing any code, read ALL of these instructions fully. 

After writing the code, mentally test every scenario listed at the bottom 

before submitting. Fix all issues yourself before returning the result.

════════════════════════════════════════

TASK

════════════════════════════════════════

Replace ONLY the Student and Admin cards on the homepage.

Touch nothing else — header, logos, school name, subtitle, footer stay 

100% identical. Only the two cards change.

════════════════════════════════════════

CARD DESIGN

════════════════════════════════════════

Both cards are identical in structure, different only in label text.

- Background: #ffffff

- Border-radius: 24px

- Box-shadow (default): 0 4px 20px rgba(0,0,0,0.07)

- Width: ~340px desktop, 100% on mobile

- Height: 320px fixed (so canvas has stable dimensions)

- Layout: side by side on desktop/tablet, stacked on mobile

- Gap between cards: 24px

- NO icons, NO arrows, NO subtitles, NO extra elements

- Only text label — Card 1: "STUDENT" | Card 2: "ADMIN"

- Label style: font-weight 700, letter-spacing 0.18em, font-size 1.05rem,

  color #1a1a1a, positioned top-left at padding 26px 0 0 26px

- Cursor: pointer on hover

════════════════════════════════════════

ANIMATION — READ CAREFULLY

════════════════════════════════════════

Each card has a <canvas> in its bottom 65%.

The canvas renders 70 animated fan lines at 60fps via requestAnimationFrame.

HOW TO DRAW EACH FRAME:

1. Clear the canvas fully each frame

2. Draw a white rectangle over entire canvas (clearRect alternative for masks)

3. Set canvas globalAlpha to current opacity value (default 0.5, hover 1.0)

LINES:

- 70 lines total, indexed 0 to 69

- All lines originate from ONE point: (canvas.width / 2, canvas.height + 10)

  — this is the focal point, slightly below canvas bottom edge

- Each line ends at a point along the TOP edge of the canvas:

  endX = (lineIndex / 69) * canvas.width

  endY = 0

- Each line is a quadratic bezier curve:

  - Start: focal point

  - End: top edge point

  - Control point:

      cpX = (startX + endX) / 2

      cpY = (startY + endY) / 2 - 80 + Math.sin(time * 0.7 + lineIndex * 0.13) * 35

  (time = elapsed seconds from animation start)

LINE COLORS — assign by index:

- Index 0–17:   stroke teal   #3ecfb2 fading to mint  #6edaa8

- Index 18–34:  stroke lime   #a8e063 fading to       #c8f060

- Index 35–50:  stroke yellow #f0e040 fading to       #f5c842

- Index 51–69:  stroke orange #f5a623 fading to peach #f8c87a

Use linear interpolation (lerp) between the two hex values within each range.

LINE STYLE:

- strokeStyle: color from above

- lineWidth: 0.9

- No fill, only stroke

FADE MASK (critical for the soft top blur effect):

After drawing all lines, draw a gradient rectangle ON TOP:

  gradient = createLinearGradient(0, 0, 0, canvas.height * 0.45)

  gradient.addColorStop(0, 'rgba(255,255,255,1)')

  gradient.addColorStop(1, 'rgba(255,255,255,0)')

  fillStyle = gradient

  fillRect(0, 0, canvas.width, canvas.height * 0.45)

This makes lines fade smoothly into the white card at the top.

════════════════════════════════════════

HOVER BEHAVIOR

════════════════════════════════════════

- Default canvas opacity: 0.5

- Hovered canvas opacity: 1.0

- Animate opacity with a JS lerp each frame (not CSS) for smoothness:

  currentOpacity += (targetOpacity - currentOpacity) * 0.08

- On hover: card box-shadow → 0 16px 48px rgba(0,0,0,0.13)

  and transform → translateY(-6px)

- CSS transition on card: transform 0.35s cubic-bezier(0.25,0.8,0.25,1),

  box-shadow 0.35s ease

- Track hover state with onMouseEnter / onMouseLeave

- On touch devices: tap triggers hover state for 1.5 seconds then resets

════════════════════════════════════════

REACT IMPLEMENTATION RULES

════════════════════════════════════════

- Use a single reusable AnimatedCard component that accepts a `label` prop

- Use useRef for canvas element

- Use useRef for animationFrameId (NOT useState — avoids re-render issues)

- Use useRef for hoverState and currentOpacity (mutable, no re-render)

- useEffect runs once on mount, sets up ResizeObserver + animation loop

- useEffect cleanup: cancelAnimationFrame + disconnect ResizeObserver

- ResizeObserver watches the card container, updates canvas.width and 

  canvas.height to match devicePixelRatio for sharp rendering on retina:

    const dpr = window.devicePixelRatio || 1

    canvas.width = rect.width * dpr

    canvas.height = rect.height * dpr

    ctx.scale(dpr, dpr)

  Store logical width/height separately for drawing calculations

- Animation loop uses performance.now() for time, NOT Date.now()

- No useState inside the animation loop — all animation state in refs

════════════════════════════════════════

PERFORMANCE & COMPATIBILITY

════════════════════════════════════════

- willChange: 'transform' on card CSS for GPU compositing

- canvas style: position absolute, bottom 0, left 0, width 100%, height 65%

  pointer-events: none (so hover still works on card div)

- If canvas context is null (e.g. old browser), show plain white card — 

  wrap ctx operations in `if (!ctx) return`

- Wrap entire animation loop in try/catch — on error, cancel and 

  show plain fallback

- Use `requestAnimationFrame` only, never setInterval or setTimeout for animation

════════════════════════════════════════

RESPONSIVE LAYOUT

════════════════════════════════════════

Desktop (>768px): 

  flex row, gap 24px, cards ~340px wide, centered

Tablet (480–768px): 

  flex row, cards flexible width (calc(50% - 12px))

Mobile (<480px): 

  flex column, cards 100% width, height 280px

════════════════════════════════════════

SELF-CHECK BEFORE SUBMITTING

════════════════════════════════════════

Go through EVERY item below and fix it before returning:

[ ] Animation runs at 60fps with no jank on a slow CPU

[ ] Lines fan from bottom-center focal point like a sunrise

[ ] Gradient colors go teal → lime → yellow → orange left to right

[ ] Soft white fade covers top 40% of canvas (lines dissolve into card)

[ ] Hover smoothly transitions opacity and lifts card

[ ] Touch tap triggers hover state on mobile

[ ] ResizeObserver correctly updates canvas on window resize

[ ] Retina/HiDPI screens render sharp (devicePixelRatio applied)

[ ] Animation loop is cancelled on unmount — no memory leaks

[ ] Canvas context null check exists — no crash on unsupported browsers

[ ] Try/catch wraps animation loop

[ ] No TypeScript errors

[ ] No ESLint warnings

[ ] No console.log or console.error in production code

[ ] Only "STUDENT" and "ADMIN" text visible — no icons, no arrows

[ ] Rest of page (header, logos, school name, footer) is untouched

[ ] Works on Chrome, Safari, Firefox, Edge

[ ] Works on iOS Safari (check canvas sizing on retina phone)

[ ] Works on Android Chrome

[ ] Cards are side by side on desktop, stacked on mobile

[ ] Card height is consistent and not collapsing

Only return the code after all checkboxes pass. By teh way if you wondering that about car size card size will be same as old one but remvoe icon keep only text btu the etxt also has to be good one not just simple, normal text, also why i am telling that i ened this motion animation wave cause, see this card gif this look so wonderfull!, btw dont look at the card size, but look at the desing and motion animation, I nee dlike that wave one with , pls as on the imaeg the desing they used i need exact copy cat no diffrnce  of desing aniamtion and motion plsss