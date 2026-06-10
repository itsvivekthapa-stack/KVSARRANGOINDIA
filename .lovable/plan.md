# KVS Arrango — Pre-launch Polish Plan

Strict scope: UI/branding/assets only. No changes to Firebase config, Supabase, auth, routing, generator, scheduling, timetable data, or admin/student business logic.

## Fixes

1. **Header wordmark (SiteHeader.tsx)**
  - Crop `src/assets/arrango-wordmark.png` to remove transparent padding (using ImageMagick in sandbox).
  - Bump class from `h-7 sm:h-8` → `h-9 sm:h-10 lg:h-11`.
2. **Favicons / PWA icons** — replace all 5 PNGs in `/public/` using uploaded `SITE_ICON .png`:
  - `favicon.png` 64×64 cream bg
  - `arrango-icon-192.png` 192×192 cream bg
  - `arrango-icon-512.png` 512×512 cream bg
  - `arrango-icon-maskable-512.png` 512×512 navy bg, icon at ~80% safe zone
  - `apple-touch-icon.png` 180×180 cream bg
  - Bump `?v=5` → `?v=6` in `index.html`.
3. **Version badge (CreditLine.tsx)**
  - Remove pulsing dot + `dotClass`.
  - Rectangular (rounded-sm) bordered label.
  - Text: `KVS ARRANGO · V1.0.2`, uppercase, `tracking-wider text-[10px]`.
  - Tooltip: "Build 1.0.2 — Production Release".
4. **Homepage KVS logo (Index.tsx + kvs-pmshri-combined.png)**
  - Trim transparent padding from PNG.
  - Bump class `h-24 sm:h-32 lg:h-36` → `h-28 sm:h-36 lg:h-40`.
5. **kvs-logo.png crop** — trim transparent padding (used by Brand + AdminLayout). No JSX changes.
6. **404 redesign (NotFound.tsx)**
  - `min-h-dvh flex flex-col bg-background` with `SiteHeader` + `SiteFooter`.
  - Centered `institutional-card` with serif "404 — Page not found", calm body line, Button link to `/`.
  - Remove `console.error` effect.
7. **min-h-screen → min-h-dvh** in `Auth.tsx` (×2), `ForgotPassword.tsx`, `ResetPassword.tsx`.
8. **AdminLayout.tsx** — change the "Awaiting approval" Clock icon wrapper `text-accent` → `text-primary`. Only that element.
9. **Doc titles** — add `useDocumentTitle("Forgot password")` and `useDocumentTitle("Reset password")` in the two recovery pages.
10. **Student credit line** — In `Student.tsx`, change `<CreditLine />` (or footer usage) to `variant="home"` so it reads "Developed & Programmed by Vivek Thapa · Idea by Nikunj Kumar". Admin pages keep the default variant. Will check `SiteFooter`/`Student.tsx` to apply the minimal change.

## Files to be modified

- `src/assets/arrango-wordmark.png` (cropped)
- `src/assets/kvs-pmshri-combined.png` (cropped)
- `src/assets/kvs-logo.png` (cropped)
- `public/favicon.png`, `public/arrango-icon-192.png`, `public/arrango-icon-512.png`, `public/arrango-icon-maskable-512.png`, `public/apple-touch-icon.png` (regenerated from SITE_ICON)
- `index.html` (cache-bust v6)
- `src/components/SiteHeader.tsx` (height class)
- `src/components/CreditLine.tsx` (badge redesign)
- `src/pages/Index.tsx` (logo height class)
- `src/pages/NotFound.tsx` (full redesign)
- `src/pages/Auth.tsx`, `src/pages/ForgotPassword.tsx`, `src/pages/ResetPassword.tsx` (dvh + titles)
- `src/components/AdminLayout.tsx` (Clock color)
- `src/pages/Student.tsx` or `src/components/SiteFooter.tsx` (credit variant for student page)

## Not touched

firebase.json, supabase/*, src/lib/auth.tsx, src/App.tsx (routing), src/lib/generator.ts, src/lib/publishScheduled.ts, timetable data, admin workflow pages, upload logic, arrangement logic.

## Verification

- Visual check via preview screenshot for header, favicon (tab), homepage logo, 404, badge.
- Build runs automatically by the harness.  
  

  I need four small branding and UI fixes before deployment. Please do not touch any functionality — no Firebase config, no auth, no database, no routing, no admin or student logic, no arrangement generator, no scheduling. Only the four things listed below.
  Fix 1 — Sticky header logo is too small
  The ARRANGO wordmark in the sticky header (src/components/SiteHeader.tsx) is currently using h-7 sm:h-8. This renders the logo at only 28–32px tall, which is far too small for a header wordmark. Please increase it to at least h-9 sm:h-10 lg:h-11. The logo should feel like a real brand identity in the header, not a tiny thumbnail. Use the uploaded ARRANGO wordmark image as the visual reference. Keep the aspect ratio correct and ensure it stays vertically centred in the header.
  Fix 2 — All favicon and PWA icons show a plain blue square
  The current files in the /public/ folder (favicon.png, arrango-icon-192.png, arrango-icon-512.png, arrango-icon-maskable-512.png, apple-touch-icon.png) are all just a solid dark navy square with no ARRANGO branding at all. Please replace all of them using the uploaded ARRANGO icon image. Generate the correct sizes: 64×64 for favicon, 192×192, 512×512, and 180×180 for apple-touch-icon. For the maskable version, centre the icon in the safe zone against a navy background. After replacing the files, bump the cache-bust query string in index.html on all the favicon link tags from ?v=5 to ?v=6 so browsers pick up the new icons after deployment.
  Fix 3 — Version badge feels generic and auto-generated, needs update to v1.0.2
  The version badge in src/components/CreditLine.tsx currently shows v1.0.1 with a pulsing green animated dot. The pulsing animation makes it look like an AI tool status indicator rather than a professional release label. Please remove the pulsing animation entirely and redesign the badge as a clean, minimal product label. The text should read KVS Arrango · v1.0.2. Use small uppercase tracking, a simple rectangular border (not a pill), no dot, no animation. The tooltip can say Build 1.0.2 — Production Release. It should feel intentional and production-ready, not auto-generated.
  Fix 4 — KVS logo on the homepage appears tiny inside a large white box
  On the homepage (src/pages/Index.tsx), the kvs-pmshri-combined.png image has excessive transparent whitespace baked into the PNG file itself — roughly 30% empty space on the top and bottom. This makes the actual logo appear very small inside what looks like an oversized white container. Please either crop the image to remove the transparent padding, or if image editing is not possible, increase the display size significantly so the logo feels prominent. The image is used with h-24 sm:h-32 lg:h-36 — increase this to at least h-28 sm:h-36 lg:h-40 as a minimum, or crop the source image so the logo fills its space properly. Use the uploaded KVS emblem as the visual reference for how prominent and clear it should look. The logo should immediately communicate official Kendriya Vidyalaya branding when the page loads.
  Important — please confirm after making changes:
  List every file you modified
  Confirm that no routing, auth, Firebase, database, admin, or student logic files were touched
  This is the final pre-launch polish prompt for KVS Arrango. The application will be officially launched in our school after these fixes. Please review everything carefully. Do not modify any Firebase config, Supabase logic, auth, database, routing, scheduling, admin workflows, arrangement generator, or student portal logic. Only the UI and branding items listed below.
  Fix 1 — Sticky header ARRANGO logo is too small
  In src/components/SiteHeader.tsx, the logo image uses the class h-7 sm:h-8. This makes the wordmark render at only 28–32px tall, which is far too small for a header. Please change it to h-9 sm:h-10 lg:h-11. Also note: the source image src/assets/arrango-wordmark.png has significant transparent padding baked in (about 37% on top and bottom). If possible, crop or replace the image so the wordmark fills it edge-to-edge — that is the proper fix. If image editing is not available, at minimum increase the height class as described. Use the uploaded ARRANGO wordmark as the visual reference.
  Fix 2 — All favicons and PWA icons show a plain blue square
  The files public/favicon.png, public/arrango-icon-192.png, public/arrango-icon-512.png, public/arrango-icon-maskable-512.png, and public/apple-touch-icon.png are all currently just a solid #0b1e4a navy square. There is no ARRANGO branding in any of them. Please replace all five files using the uploaded SITE_ICON_.png icon image. Generate at the correct sizes: 64×64 for the favicon, 192×192 and 512×512 for the PWA icons, 512×512 with safe-zone padding on a navy background for the maskable version, and 180×180 for the Apple touch icon. After replacing, bump the ?v= cache-bust string in index.html on all favicon link tags from ?v=5 to ?v=6.
  Fix 3 — Version badge looks AI-generated and needs to be updated to v1.0.2
  In src/components/CreditLine.tsx, the version badge shows v1.0.1 with a pulsing green animated dot (animate-ping). This looks like a generic AI tool status indicator rather than a professional release label. Please remove the pulsing dot and its animation entirely. Redesign the badge as a small, clean, rectangular label with a simple border. The text should read KVS Arrango · v1.0.2. Use small uppercase tracking. No animation, no dot, no pill shape. The tooltip can read Build 1.0.2 — Production Release. The badge should feel intentional and understated — like a version stamp on official software.
  Fix 4 — KVS logo on the homepage appears tiny with excessive white space
  In src/pages/Index.tsx, the KVS combined logo image (src/assets/kvs-pmshri-combined.png) has roughly 30% transparent padding baked in at the top and bottom of the PNG. This makes the visible logo appear tiny and surrounded by empty space even though it has a large height class. Please crop the image to remove that transparent padding, or replace it with the uploaded KVS emblem image that fills the frame properly. Also increase the display height from h-24 sm:h-32 lg:h-36 to h-28 sm:h-36 lg:h-40 so the logo has proper visual weight. The KVS branding should feel prominent and official the moment the homepage loads.
  Fix 5 — The 404 Not Found page is completely off-brand
  The file src/pages/NotFound.tsx uses a plain bg-muted background with no SiteHeader, no SiteFooter, no KVS branding, and generic text reading "Oops! Page not found". If any teacher or student accidentally types a wrong URL, they see a page that looks nothing like the rest of the application. Please redesign this page to match the application's design system. It should use bg-background, include the SiteHeader and SiteFooter components, show the KVS branding, and display a clear, calm message. Something like "Page not found" with a brief explanation and a button back to the homepage. Match the typography (Fraunces for the heading, Inter for body), use the cream background and maroon accent consistent with the rest of the app. Keep it simple and dignified — appropriate for a school environment.
  Fix 6 — Three pages use min-h-screen instead of min-h-dvh, causing layout issues on mobile
  On mobile devices, min-h-screen (which equals 100vh) does not account for the browser's address bar, causing the page to be too tall and content at the bottom to be partially hidden. The correct value is min-h-dvh, which is already used correctly on the homepage and student page. Please update these three pages:
  src/pages/Auth.tsx — both min-h-screen occurrences (the loading spinner wrapper and the main page wrapper)
  src/pages/ForgotPassword.tsx — the outer wrapper
  src/pages/ResetPassword.tsx — the outer wrapper
  Change every instance of min-h-screen in these three files to min-h-dvh.
  Fix 7 — The "Awaiting approval" icon in the admin layout is nearly invisible
  In src/components/AdminLayout.tsx, the Clock icon in the "Awaiting approval" screen uses text-accent as its colour class. However, the --accent CSS variable resolves to hsl(0 55% 95%) which is an extremely pale pink — almost white — making the icon nearly invisible against the bg-accent-soft (pure white) container. Please change text-accent to text-primary on that specific element so the clock icon is clearly visible in the maroon brand colour. Only change this one icon's text colour class — do not change anything else on that screen.
  Important — after making all changes, please confirm:
  Every file modified (list each one)
  The 404 page now uses SiteHeader, SiteFooter, and bg-background
  Version shows v1.0.2 in CreditLine.tsx
  The three min-h-screen → min-h-dvh changes are done
  No routing, Firebase, Supabase, auth, database, admin, student, or arrangement logic was touched
  The production build (npm run build) completes without errors
  Confirm the version is now 1.0.2 everywhere it appears
  Final School Launch Prompt — Copy and paste this entire thing
  Attach all three images before sending:
  SITE_ICON_.png — ARRANGO icon for all favicon and PWA icon replacements
  Screenshot_2026-05-28_123648.png — full ARRANGO wordmark for header logo reference
  download__1_.jpg — KVS Kendriya Vidyalaya emblem for homepage and sidebar reference
  READ THIS BEFORE DOING ANYTHING.
  This is the official pre-launch quality pass for KVS Arrango. This application will be deployed on Firebase Hosting and used daily by teachers and students at PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt, Shift II. Everything must work correctly after npm run build and Firebase deployment — not just in local development. Every fix listed here is confirmed, specific, and required. Do not skip any item. Do not partially implement any item. Do not modify anything not listed here. At the end, confirm every single item in the checklist provided.
  DO NOT TOUCH under any circumstances:
  Firebase config (firebase.json), Supabase client, authentication logic (src/lib/auth.tsx), database queries, routing (src/App.tsx), arrangement generator (src/lib/generator.ts), timetable data (src/lib/timetable-data.json), scheduling logic (src/lib/publishScheduled.ts), admin pages logic, student portal logic, upload logic, or any .ts/.tsx file not explicitly listed in the fixes below.
  FIX 1 — Sticky header ARRANGO logo is too small
  File: src/components/SiteHeader.tsx
  The <img> tag for the ARRANGO wordmark has class h-7 sm:h-8. This renders the logo at 28–32px tall, which is invisible at a normal viewing distance. The source image src/assets/arrango-wordmark.png also has approximately 37% transparent padding baked into the top and bottom of the PNG canvas, meaning even the current height classes render almost no visible logo.
  Do both of the following:
  Crop src/assets/arrango-wordmark.png to remove all transparent padding so the wordmark fills the image edge-to-edge. Keep the aspect ratio. Do not stretch or distort it.
  Change the height class to h-9 sm:h-10 lg:h-11.
  The ARRANGO wordmark must be clearly readable as the primary brand identity in the header at all screen sizes. Use the uploaded wordmark image as your visual reference.
  FIX 2 — All favicon and PWA icons are plain blue squares with no branding
  Files: public/favicon.png, public/arrango-icon-192.png, public/arrango-icon-512.png, public/arrango-icon-maskable-512.png, public/apple-touch-icon.png, index.html
  Every icon file in the public/ folder is currently a solid #0b1e4a navy square. Not a single one carries ARRANGO branding. Use the uploaded SITE_ICON_.png to replace all five:
  public/favicon.png → 64×64, cream (#F5EFE1) background, ARRANGO icon centred
  public/arrango-icon-192.png → 192×192, cream background
  public/arrango-icon-512.png → 512×512, cream background
  public/arrango-icon-maskable-512.png → 512×512, ARRANGO icon centred in safe zone (80% of canvas), navy #0b1e4a background behind it — this is the Android adaptive icon format and must be correct
  public/apple-touch-icon.png → 180×180, cream background
  After replacing all five files, in index.html, change every ?v=5 on the favicon and apple-touch-icon link tags to ?v=6. This forces browsers to fetch the new icons and not serve the old cached blue squares.
  These icons must look correct in the browser tab, Android home screen, iOS home screen, and PWA install prompt — all of which are used after Firebase deployment.
  FIX 3 — Version badge is AI-generated looking and stuck on v1.0.1
  File: src/components/CreditLine.tsx
  The badge currently shows v1.0.1 with a pulsing animate-ping green dot. Remove the dot and its animation entirely. Remove the dotClass variable. Change the badge shape from a pill to a small rectangle. Change the text to KVS Arrango · v1.0.2. Use uppercase tracking-wider text-[10px]. The border should be a simple 1px border, no fill background beyond what already exists. The tooltip text should read Build 1.0.2 — Production Release. No animation anywhere on this element. It should read like a product version label, not a chat tool status indicator.
  FIX 4 — KVS logo on the homepage is tiny inside a large white space
  File: src/pages/Index.tsx, src/assets/kvs-pmshri-combined.png
  The combined KVS logo image has approximately 30% transparent padding baked into the top and bottom of the PNG. When rendered, the actual logo occupies only a small portion of the space the element takes up, making it appear tiny. Do both:
  Crop src/assets/kvs-pmshri-combined.png to remove all transparent padding. The logos should fill the image fully with only a small margin. Do not change the content — only remove empty transparent space.
  In Index.tsx, change the height class from h-24 sm:h-32 lg:h-36 to h-28 sm:h-36 lg:h-40.
  The KVS emblem and PM SHRI mark must be immediately prominent and recognisable when the homepage loads. Use the uploaded KVS emblem as your quality reference.
  FIX 5 — The KVS logo is also used in the admin sidebar and auth pages with the same whitespace problem
  File: src/assets/kvs-logo.png, src/components/AdminLayout.tsx, src/components/Brand.tsx
  kvs-logo.png has the same transparent padding issue — about 21% empty space baked in on the top and bottom, and 30% on each side. This image is used in:
  The admin sidebar header at h-12 w-12
  The mobile admin header at h-9 w-9
  The Brand component (used on the sign-in, forgot password, and reset password pages) at h-20 w-20
  In all of these places the actual emblem appears significantly smaller than the container it is in. Crop src/assets/kvs-logo.png to remove the transparent padding so the emblem fills the image properly. Do not change any of the JSX or class names — only replace the image file so the emblem uses its full display area.
  FIX 6 — The 404 page is completely off-brand
  File: src/pages/NotFound.tsx
  The current 404 page uses bg-muted, has no SiteHeader, no SiteFooter, and shows generic text — "Oops! Page not found". If a teacher or student navigates to a wrong URL they see a page that shares nothing visually with the rest of the application. This is unacceptable for a school deployment.
  Redesign this page so it matches the application's design system:
  Use min-h-dvh flex flex-col bg-background on the root wrapper
  Include <SiteHeader /> at the top
  Include <SiteFooter /> at the bottom
  Centre the content with a flex-1 flex items-center justify-center main section
  Use a font-serif heading for "404 — Page not found" or similar
  A short, calm body line such as "The page you are looking for does not exist or has been moved."
  A button or link back to the homepage using the existing Button component and maroon primary colour
  Match the institutional-card card styling, Fraunces serif heading, Inter body text, and cream background that the rest of the site uses
  Do not console.error on 404 — remove that useEffect entirely, it serves no production purpose
  FIX 7 — Three pages use min-h-screen instead of min-h-dvh, breaking layout on mobile
  Files: src/pages/Auth.tsx, src/pages/ForgotPassword.tsx, src/pages/ResetPassword.tsx
  On mobile browsers, min-h-screen equals 100vh which does not account for the browser address bar. This causes content to be clipped at the bottom on phones. The correct value, already used properly on Index.tsx and Student.tsx, is min-h-dvh. Change every instance of min-h-screen to min-h-dvh in all three files. There are two occurrences in Auth.tsx (the loading spinner wrapper and the main page wrapper), and one each in the other two files.
  FIX 8 — The "Awaiting approval" Clock icon is invisible
  File: src/components/AdminLayout.tsx
  In the screen shown to users whose accounts are pending approval, the Clock icon container uses text-accent. The CSS variable --accent resolves to hsl(0 55% 95%) which is an extremely pale pinkish white. Combined with the bg-accent-soft (pure white) container, the clock icon is essentially invisible. Change text-accent to text-primary on that one element only (the div wrapping the <Clock /> icon). This makes the icon appear in the brand maroon colour so it is clearly visible. Do not change anything else in that component.
  FIX 9 — ForgotPassword and ResetPassword pages are missing document titles
  Files: src/pages/ForgotPassword.tsx, src/pages/ResetPassword.tsx
  Both pages do not call useDocumentTitle(), so the browser tab still shows the full app title "KVS Arrango — PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt" while on sub-pages. Add useDocumentTitle("Forgot password") at the top of ForgotPassword() and useDocumentTitle("Reset password") at the top of ResetPassword(). Import the hook the same way it is imported in Auth.tsx.
  FIREBASE HOSTING VERIFICATION — This is mandatory, not optional
  After making all the above changes, confirm the following are true:
  The Firebase hosting configuration in firebase.json includes ** → /index.html SPA rewrite. This is already present and must not be removed, as it is what makes direct URL access and page refresh work on Firebase.
  The icon files in public/ will be served with long-term cache headers (max-age=31536000, immutable) by the existing Firebase headers config. The ?v=6 query string in index.html is what forces browsers to fetch new icons rather than serving old cached ones. Confirm index.html has ?v=6 on all five icon references.
  Run npm run build and confirm zero errors before considering any fix complete.
  MANDATORY COMPLETION CHECKLIST — Reply with this filled in
  When all fixes are done, confirm by listing every single file modified and answering each item:
  Files modified:
  1. [list each file]
  Confirmation:
  [ ] src/assets/arrango-wordmark.png cropped, header class updated to h-9 sm:h-10 lg:h-11
  [ ] src/assets/kvs-pmshri-combined.png cropped, Index.tsx height updated
  [ ] src/assets/kvs-logo.png cropped
  [ ] All 5 public/ icon files replaced with ARRANGO branding from uploaded SITE_ICON_.png
  [ ] index.html favicon cache-bust changed from ?v=5 to ?v=6
  [ ] CreditLine.tsx shows "KVS Arrango · v1.0.2", no pulsing dot, no animation
  [ ] NotFound.tsx uses SiteHeader, SiteFooter, bg-background, on-brand design
  [ ] Auth.tsx both min-h-screen → min-h-dvh
  [ ] ForgotPassword.tsx min-h-screen → min-h-dvh, useDocumentTitle added
  [ ] ResetPassword.tsx min-h-screen → min-h-dvh, useDocumentTitle added
  [ ] AdminLayout.tsx Clock icon changed from text-accent to text-primary
  [ ] Zero Firebase config, Supabase, auth, routing, or data logic files touched
  [ ] npm run build completes with zero errors
  LOVABLE BROTHER THIS ALL PROMPTS IS WRITTEN BY THE CLAUDE FOR U SO DOTN FOLLOW HIS EXACT COMMANDS CAUSE I DONT WANT TOO HUGE OR TOO SMALL OKAY? GOOD!
  AND ALSO CLAUDE ONE LASTT HING IS THAT, U HAVE TO DO FULLY UNDER 5 CREDITS AS U KNWO I AHEV 5 ONYL SO POOSH EVERYTHIGN AND TEH ALST THIGN IS THAT, THE CREDIT LINE IN FOOTER OF IN HOMEPAGE ONYL AS U KNWO ONLY IN HOMEPAGE WE HAEV THIS Developed & Programmed by Vivek Thapa · Idea by Nikunj Kumar
  OTHER VISE IN ALL PAGES LIKE STUDENT AND ADMIN WE AHEV THIS
  Developed & Programmed by Vivek Thapa, 
  NOW SIMPLY WHAT I WANT  THE THE CREDIT LINE IS IN HOMEPAGE 
  WILL BE THIS :- Developed & Programmed by Vivek Thapa · Idea by Nikunj Kumar
  AND ON STUDNET THIS AS WELL:- Developed & Programmed by Vivek Thapa · Idea by Nikunj Kumar
  BUT KEEP THE THE OLD ONE IN ADMIN ONE OR EVERYWHERE KEEP THIS :- Developed & Programmed by Vivek Thapa,  
  JUST U HAEV TO CHANEG IN STUDENT ONE ONLY! CAUSE HOMEPAGE HAS ALREADY THAT ONE
  This prompt covers separate improvements. Read both completely before touching any code. Do not modify anything outside of what is listed. No Firebase logic, no Supabase, no auth, no arrangement generator, no routing changes beyond what is described.  
  and also IN END THERE NO HAS TO BE SMALL OR BIGG, BUT BUT IT HAS TO BE PERFECT .