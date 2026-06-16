## Plan — Homepage Student/Admin cards redesign

Scope = only the two role cards on `src/pages/Index.tsx`. Firebase, Supabase, auth, routing, generator, and all other pages are untouched.

### 1. Icon prep (your uploads have huge transparent padding)

The two PNGs you provided are mostly empty space — the actual icon only occupies the centre ~30%. Before using them I will:

- Auto-trim the transparent padding off both `admin-icon.png` and `student-icon.png` with `sharp` (`.trim()`), so the bounding box is the icon itself with zero whitespace.
- Save the trimmed versions to `/tmp`, upload via `lovable-assets create --file` → write pointers to `src/assets/admin-icon.png.asset.json` and `src/assets/student-icon.png.asset.json`.
- In the card, render the trimmed icon at ~78% of the card height, anchored bottom-right, bleeding ~14% past the right/bottom edges — matching the scale shown in mockup images 2 and 4 exactly. `object-contain` preserves native aspect ratio (no stretching).
- Preload both via `<link rel="preload" as="image">` in `index.html` so there is no flash-of-missing-image on slow networks.

### 2. New component: `src/components/HomeRoleCard.tsx`

One reusable component used twice with props: `to`, `label`, `theme: "admin" | "student"`, `icon`, `ariaLabel`.

Layered structure inside an `aspect-[450/240]` `<Link>` with `overflow-hidden`:

- **Layer 1** — base gradient (animated between rest/active gradient stops).
- **Layer 2** — inline SVG wavy bands (two stacked `<path>` shapes matching the reference curves, white at 10-18% opacity) — crisp at every resolution.
- **Layer 3** — inline SVG sparkles (8-10 four-point stars at randomized positions, gentle twinkle keyframes). Paused via `animation-play-state: paused` when card is active or off-screen (IntersectionObserver).
- **Layer 4** — bold label text (Inter 900, tight tracking, slight text-shadow to match reference). `motion.span` animates `x / y / scale / transformOrigin` between centered and top-left.
- **Layer 5** — icon `<img>` (`motion.img`), bottom-right with negative `right`/`bottom` for the bleed, animates from `{opacity:0, scale:0.6, x:40, y:40, rotate:-8}` → `{opacity:1, scale:1, x:0, y:0, rotate:0}`.

### 3. Animation choreography (framer-motion)

Add `framer-motion` dependency. Single shared `animate` state driven by `hover || focus || tap || (touch && inView)`, with `useReducedMotion()` short-circuiting to instant cross-fade.

Staggered enter timeline:

1. Gradient deepens — 220ms `easeOut`.
2. Sparkles fade out — 180ms, starts at 60ms.
3. Label slides center → top-left — 380ms spring (stiffness 220, damping 26), starts at 80ms.
4. Icon enters from bottom-right — 520ms spring (stiffness 180, damping 18), starts at 160ms, slight rotate settle.

Ambient idle motion while active: icon `y: [0, -3, 0]` 4s loop + slow gradient drift. Framer-motion handles reverse-from-current-position natively → rapid hover toggle never flickers or restarts. Only `transform` + `opacity` animated. `will-change: transform` set only on label + icon. Touch devices: IntersectionObserver triggers active state once when scrolled into view, holds 2.4s, reverts. Tap also toggles for 2.4s.

### 4. Theme tokens (component-scoped)

- Admin rest: `linear-gradient(135deg, #ff6b65 0%, #fb3e42 55%, #f4353c 100%)`
- Admin active: `linear-gradient(135deg, #ff463d 0%, #fd0e14 55%, #eb2026 100%)`
- Student rest: `linear-gradient(135deg, #c360fb 0%, #c86ffd 55%, #c57bf8 100%)`
- Student active: `linear-gradient(135deg, #b94ff8 0%, #c060fb 55%, #b870f5 100%)` (subtle, per spec).

### 5. `src/pages/Index.tsx` integration

Remove inline `RoleCard` helper. Replace with two `<HomeRoleCard>` instances in the same grid (`sm:grid-cols-2`, stacks on mobile, aspect ratio preserved). Routes unchanged: `/student`, `/auth`. aria-labels: "Student — view today's arrangement", "Admin — staff portal access".

### 6. Verification before reporting done

- `npm run build` (auto by harness).
- Preview at 320, 768 landscape, 1280, 1920 — screenshot each.
- Rapid hover toggle via `browser--act` → confirm no flicker.
- 6× CPU throttle via `browser--performance_profile` → confirm no jank.
- DOM inspect: sparkles paused when card is active / off-screen.
- Confirm icons match mockup scale (occupy ~78% of card height, bleed past edge).

### Files touched

- `package.json` (+ `framer-motion`)
- `src/assets/admin-icon.png.asset.json` (new, trimmed)
- `src/assets/student-icon.png.asset.json` (new, trimmed)
- `src/components/HomeRoleCard.tsx` (new)
- `src/pages/Index.tsx` (swap cards only)
- `index.html` (two `<link rel="preload">` for icon URLs)

### Explicitly NOT touched

Firebase config, `firebase.json`, Supabase client, auth, `App.tsx` routes, generator, admin pages, student data, SiteHeader, SiteFooter, version watcher, global `index.css` motion rules.  
This prompt redesigns only the Student and Admin entry cards on the homepage. Do not touch Firebase, Supabase, auth, routing, data logic, or any other page. If a previous instruction replaced these cards with a full-screen split-panel layout with no cards, discard that — this prompt is the new, current instruction for the homepage's Student/Admin section, and it brings cards back, but in a completely different visual form than before.

What I'm giving you

Four reference images, each exactly 450px × 240px. They show two cards, each with two visual states:

Image 1 — Admin card, rest state (no hover): centered bold "ADMIN" text on a warm red gradient with a wavy diagonal band pattern and small white sparkle/star accents scattered across the surface. No icon visible.

Image 2 — Admin card, hover/active state: the "ADMIN" text has moved to the top-left corner, and a white 3D-style icon (a person figure next to a gear) has appeared, large, anchored to the bottom-right corner, bleeding slightly past the card's edge. The red gradient is deeper and more saturated in this state. Sparkles are no longer visible — the icon has taken their place visually.

Image 3 — Student card, rest state: centered bold "STUDENT" text on a purple/violet gradient, same wavy band pattern, same scattered white sparkles. No icon.

Image 4 — Student card, hover/active state: "STUDENT" text moved to top-left, a white 3D graduation-cap icon appears large in the bottom-right, bleeding past the edge slightly. Same purple family, sparkles replaced by the icon.

Exact colors to use (sampled directly from the images, use these as your gradient stops rather than approximating):

Admin rest gradient: #ff6b65 → #fb3e42 → #f4353c (diagonal, top-left to bottom-right)

Admin hover gradient (deeper/more saturated): #ff463d → #fd0e14 → #eb2026

Student rest gradient: #c360fb → #c86ffd → #c57bf8

Student hover gradient: same purple family, very close to rest — the purple card barely shifts saturation between states, unlike the red card which intensifies noticeably. Keep this difference — admin's gradient shift on hover should be more dramatic than student's.

What to build

Recreate this design faithfully. Don't invent a new visual style — match the colors, the wavy band shapes, the bold rounded typography treatment, the sparkle accents, and the icon placement as closely as you can. The wavy bands and sparkles should be built with CSS/SVG so they stay crisp at any resolution — don't just drop the PNGs in as flat background images. For the two 3D-style icons (person+gear for Admin, graduation cap for Student), if you can't recreate that exact illustrated style, use the closest equivalent icon from your icon library rendered in white, sized and positioned to match the bottom-right placement shown — prioritize getting the position, scale, and "bleeding past the edge" treatment right even if the icon style itself is simpler than the reference.

Card dimensions: 450×240px is the baseline/desktop size — that's a 15:8 aspect ratio (1.875:1). Use CSS aspect-ratio: 450/240 on the card so it scales down proportionally on smaller screens rather than distorting. On mobile, cards can stack vertically and shrink to fit the container width while maintaining this exact ratio.

Text repositioning between states: rest state = text dead-center (both axes); hover/active state = text anchored top-left with appropriate padding. This repositioning itself needs to be part of the animated transition, not an instant jump.

The animation — this is the most important part

I'm intentionally not telling you which specific animation technique to use — that's your call as the one building this. What I do need:

The transition between rest and active state must feel smooth, fluid, and intentional — like motion design from a high-end animated film studio, not a basic CSS fade or a linear snap. Think about staggering the different elements (background gradient shift, text repositioning, icon entrance, sparkle exit) so they don't all move in perfect unison — that's what makes motion feel alive rather than mechanical. Consider easing curves with some spring or overshoot character rather than flat linear or basic ease-in-out, consider whether the icon should scale up from nothing, slide in from off-card, rotate slightly as it settles, or some combination — your judgment. The reverse transition (hover out, back to rest) should be just as polished as the forward one, not a simple instant revert.

Use transform and opacity for all animated properties (not width, height, top/left directly) so the motion stays smooth and GPU-accelerated.

Devices without hover — tablets and phones

Hover doesn't exist on touch devices, so rest-state-only would mean mobile users never see the icon or the richer active state, and the user explicitly wants the animation experience present on all devices, not skipped. Pick whichever of these you think works best, or combine them:

Trigger the same rest→active transition on tap, holding the active state briefly before reverting, or holding it until tapped elsewhere

Trigger the transition automatically once when the card scrolls into view (using an intersection observer), so mobile users see the animation play once as they scroll down to it

Whichever you choose, the touch experience should still feel like a deliberate, designed moment — not the icon just appearing instantly with no motion at all.

Accessibility and technical requirements

These cards are links — Admin card routes to /auth, Student card routes to /student. Keep these working exactly as they currently do.

Keyboard users tabbing to these cards via :focus-visible should see the same active-state transition that mouse users get on :hover — don't make this a mouse-only experience.

Each card needs a clear aria-label ("Student — view today's arrangement" / "Admin — staff portal access").

The codebase already has a global prefers-reduced-motion override in index.css that shortens all animation durations — make sure these new animations respect that existing rule rather than fighting it with !important durations.

Build these as their own component(s) (for example HomeRoleCard.tsx) used twice on the homepage with different props for color theme, label, icon, and route — don't duplicate the markup twice inline.

Do not touch

Firebase config, Supabase calls, authentication logic, routing definitions in App.tsx, the arrangement generator, admin workflows, student data fetching, or any page other than the homepage's Student/Admin card section.

Confirm when done

[ ] Two cards built at 450×240 baseline, aspect-ratio locked, responsive

[ ] Admin card: red gradient #ff6b65→#fb3e42→#f4353c (rest), deeper red on active

[ ] Student card: purple gradient #c360fb→#c86ffd→#c57bf8, subtle shift on active

[ ] Wavy band shapes + sparkles built in CSS/SVG, not flat PNG backgrounds

[ ] Text repositions center → top-left as part of the animated transition

[ ] Icon (person+gear / graduation cap) animates in on hover, bottom-right, bleeding past edge

[ ] Transition is staggered/eased, not a basic linear fade — both directions (in and out) polished

[ ] Touch devices get a real animated experience (tap-triggered or scroll-triggered), not an instant snap

[ ] :focus-visible triggers the same animation as :hover for keyboard users

[ ] aria-labels present on both cards

[ ] Routes to /student and /auth still work

[ ] Respects existing prefers-reduced-motion rule in index.css

[ ] npm run build completes with zero errors

[ ] Admin card uses admin-icon.png, not lucide UserCog

[ ] Student card uses student-icon.png, not lucide GraduationCap

[ ] Both icons preserve their native aspect ratio, no stretching

[ ] Animation reviewed for layout/paint-triggering properties, fixed to transform/opacity only where found

[ ] will-change applied only where actually needed

[ ] Sparkle animations pause when not relevant (resting state / off-screen)

[ ] Rapid hover in/out toggle tested and confirmed smooth, no flicker or restart-from-scratch

[ ] Tested under 4-6x CPU throttle — confirmed smooth

[ ] Tested on Safari rendering behavior — confirmed no breakage

[ ] Tested tablet landscape orientation — confirmed correct touch-fallback behavior

[ ] Tested at 320px width — no overflow or broken clipping

[ ] Tested at 1920px+ width — cards don't look lost

[ ] Confirmed prefers-reduced-motion correctly suppresses new animations

[ ] Icon assets preload, no flash-of-missing-image on slow network

[ ] npm run build completes with zero errors

Fix 2 — Animation: more advanced, and genuinely non-laggy

The current animation direction is good but needs two things: more sophistication, and verified smoothness under real-world conditions, not just on a fast dev machine.

Advance the motion design:

Right now you have one transition on hover-in and presumably its reverse on hover-out. Push this further — consider a multi-stage choreography rather than a single eased transition: for example the background gradient shift starting a beat before the text repositions, which starts a beat before the icon enters, each with its own slightly different easing curve (not all using the same timing function) so the motion feels layered and considered rather than one uniform animation applied to multiple elements at once. Consider adding a very subtle continuous idle motion to the icon or background while in the active state (a slow drift, a barely-perceptible breathing scale) so the card doesn't go fully static the moment the transition completes — small detail, large perceived-quality impact.

Fix the actual performance:

Before adding more motion complexity, profile what's currently there. Specifically check: are any animated properties triggering layout or paint instead of just compositing (anything other than transform and opacity is suspect — check especially if box-shadow, filter, or background-position are being animated directly, since those are expensive)? Is will-change applied to elements that are actually animating, and removed/absent on elements that aren't (overuse of will-change on too many elements burns memory, especially on low-end devices)? Are the SVG sparkle animations running continuously even when off-screen or when the card is in its resting state for a long period — if so, pause them when not needed.

Handle the rapid-toggle case: move the mouse in and out of the card quickly several times in a row, and tab in/out rapidly via keyboard. The animation must interrupt cleanly and reverse smoothly from wherever it currently is — it should never restart from scratch, skip to a jarring end state, or flicker. Test this specifically and fix it if it's not already smooth, regardless of whether you're using CSS transitions, the Web Animations API, or a JS animation library.

Fix 3 — Self-audit across worse-case devices before calling this done

Don't just verify on your own dev browser at a comfortable screen size. Before confirming completion, explicitly check this against:

A low-end Android device profile (throttle CPU 4-6x in DevTools to simulate this) — confirm the animation still feels smooth, not janky, under throttling. An older iPhone Safari profile — Safari handles backdrop-filter, box-shadow animation, and easing curves differently from Chrome; confirm nothing breaks or looks different there. A real tablet viewport in both orientations — landscape tablets often get layout treated as "desktop" by breakpoints when it should still behave like a touch device for the hover fallback logic. Very small phone widths (320–360px) — confirm the card doesn't overflow, text doesn't clip, and the icon doesn't get cut off in a way that looks broken rather than intentionally bleeding past the edge. A very large desktop monitor (1920px+ width) — confirm the cards don't look lost or awkwardly small in the layout at that scale. Reduced-motion enabled at the OS level — confirm the existing prefers-reduced-motion rule in index.css actually suppresses these new animations correctly rather than the new code bypassing it. Slow network throttling — confirm the new PNG icon assets don't cause a flash of missing/broken image before they load; preload them if needed since they're small.

Fix anything that fails any of the above before considering this complete — don't just report back issues found, resolve them.

Do not touch

Firebase config, Supabase calls, authentication logic, routing in App.tsx, arrangement generator, admin/student data logic, or any page other than the homepage's HomeRoleCard component and its direct styling.

I NEED TEH SMOOTHEST WITH OTU ANY ICON ERROR OR GLITCH OR BUG, NEED SMOOTHEST NO LAG HAS TO FEELS LIKE MADE BY SOME ONE PROFESOSNALLY THE ANIMATION AND MOTION HAS TO BE WORD BEST FIRST CLASS ONE!! LOVABLE YOU USE YOUR GOD MODE PLS

I NEED FIRST CLASS ANIMATION, I CON SHOULD NOT BE SMALL!, AND EVEY T HIGN RESPONISV EVERY DEVICE , I DONT NEED ANY BUG OR ERROR OR GLITCH OR IMP LAGGY!