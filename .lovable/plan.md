## Plan

### 1. Use the full ARRANGO logo + add it as an in-repo asset

- Save the uploaded ARRANGO wordmark (`Screenshot_2026-05-28_123648.png`) into the repo at `src/assets/arrango-logo.png` (kept inside the build, not on the Lovable CDN).
- Also save a square icon crop (the round mark from the same logo) at `public/arrango-icon-512.png` and `public/arrango-icon-192.png` for PWA / home-screen / favicon use. If a clean square crop isn't possible from the wordmark, generate a square version (dark navy background, white "A" mark) so Android/iOS get a proper square tile.
- `SiteHeader.tsx`: replace the small `site-icon.png.asset.json` thumbnail with the full ARRANGO wordmark from `src/assets/arrango-logo.png` (height-fit to the header, no separate text needed next to it on desktop; keep "KVS Arrango" text only where it still reads well on mobile, or hide it since the logo already says ARRANGO).
- Favicon stays as the small square icon only.

### 2. Fix broken images after Firebase deploy

Root cause: assets stored as `.asset.json` pointers resolve to `/__l5e/assets-v1/...` which only exists on Lovable hosting. After `npm run build` + Firebase deploy those URLs 404.

- Audit every `*.asset.json` import in the repo (header icon, KVS logo, PM SHRI combined logo, etc.).
- For each one, place the actual PNG/JPG inside the repo (`src/assets/...` for things imported by components, or `public/` for icons/manifest) and update the import to use the real file instead of the JSON pointer.
- Delete the now-unused `.asset.json` files.
- This makes Vite bundle/hash the images so they ship in `dist/assets/...` and work on any host (Firebase, localhost, Lovable).

### 3. PWA: home-screen icon shows ARRANGO logo

Manifest-only PWA (no service worker, per Lovable defaults — user only asked for the home-screen icon, not offline).

- Create `public/manifest.webmanifest` with:
  - `name`: "KVS Arrango — PM SHRI KV No. 2 Delhi Cantt"
  - `short_name`: "KVS Arrango"
  - `start_url`: "/"
  - `display`: "standalone"
  - `background_color`: "#FAF7F0" (matches site bg)
  - `theme_color`: "#0b1e4a" (matches existing theme-color)
  - `icons`: 192x192 and 512x512 PNGs + a 512x512 `purpose: "maskable"` entry
- Update `index.html`:
  - `<link rel="manifest" href="/manifest.webmanifest">`
  - `<link rel="apple-touch-icon" href="/arrango-icon-192.png">`
  - `<meta name="apple-mobile-web-app-capable" content="yes">`
  - `<meta name="apple-mobile-web-app-title" content="KVS Arrango">`
  - `<meta name="apple-mobile-web-app-status-bar-style" content="default">`
  - Update favicon links to point at the new icon.
- No service worker, no `vite-plugin-pwa` — keeps preview safe and avoids stale-cache issues.

### 4. Disable right-click / image saving across the app

- Add a tiny global handler (in `src/main.tsx` or a small `useEffect` in `App.tsx`) that calls `e.preventDefault()` on `contextmenu`, `dragstart`, and `selectstart` for `img` elements.
- Add CSS in `src/index.css`: `img { user-select: none; -webkit-user-drag: none; pointer-events: auto; }` and a utility to block long-press save on iOS via `-webkit-touch-callout: none`.
- Note for the user: this only deters casual users; it cannot truly prevent saving (DevTools / screenshots always work). Will state this honestly.

### 5. Speed / loading after Firebase deploy

- Removing Lovable CDN pointers (step 2) means Vite fingerprints the images → Firebase's existing `Cache-Control: immutable` rule in `firebase.json` now actually applies to them → fast repeat loads.
- Add `loading="eager"` + `fetchpriority="high"` on the above-the-fold header logo and the home hero logo so they paint immediately.
- Keep `loading="lazy"` on anything below the fold.
- Confirm `firebase.json` already long-caches hashed assets (it does) and that `index.html` is `no-cache` (it is) — no change needed there.
- Run `npm run build` mentally / inspect output to confirm no `__l5e` URLs remain in `dist/`.

### Files that will be created

- `public/manifest.webmanifest`
- `public/arrango-icon-192.png`
- `public/arrango-icon-512.png`
- `public/favicon.png` (replaces current favicon with ARRANGO mark)
- `src/assets/arrango-logo.png` (full wordmark for sticky header)

### Files that will be modified

- `index.html` — manifest link, apple-touch-icon, web-app meta tags, favicon swap
- `src/components/SiteHeader.tsx` — use full ARRANGO wordmark, drop CDN pointer
- `src/pages/Index.tsx` — swap PM SHRI/KVS combined logo from CDN pointer to in-repo asset
- `src/components/Brand.tsx` (if still referenced) — same swap
- `src/main.tsx` or `src/App.tsx` — global right-click / drag / long-press image guard
- `src/index.css` — image no-select / no-callout rules
- Any other component currently importing a `*.asset.json` image

### Files that will be deleted

- `src/assets/site-icon.png.asset.json`
- `src/assets/kvs-pmshri.png.asset.json`
- `src/assets/kvs-logo-official.jpg.asset.json`
- (and any other unused `.asset.json` after the swap)

### Where you should drop icon images

You don't need to place anything manually — I'll save the ARRANGO logo you already uploaded into:

- `src/assets/arrango-logo.png` (used by sticky header)
- `public/arrango-icon-512.png`, `public/arrango-icon-192.png`, `public/favicon.png` (used by PWA / browser tab / iOS+Android home screen)

If you later want a different square "app icon" (e.g. just the round ARRANGO "O" mark on a navy tile instead of the wordmark), drop a 1024×1024 PNG and I'll regenerate the 192/512/favicon from it.

### Honest caveats

- Right-click block is a deterrent only; determined users can still save images via DevTools or screenshots.
- iOS only refreshes home-screen icons after the user removes and re-adds the site to the home screen.  
  
Please configure this website so that when users tap "Add to Home Screen" on Android or iPhone, the KVS logo appears instead of the default browser icon.
  Requirements:
  - Create and configure a valid PWA manifest (manifest.json or site.webmanifest).
  - Add proper app icons in at least 192x192 and 512x512 PNG sizes.
  - Link the manifest correctly in index.html.
  - Ensure the website name and short name are configured correctly.
  - Add all required meta tags for Android and iOS home screen support.
  - Verify that the favicon, manifest icons, and home screen icons all use the arrango logo.
  - Check that the project builds successfully and works after deployment on Firebase Hosting.
  After making the changes, tell me exactly which files were created or modified and where the icon images should be placed.
  and also i can see in sticky header u used arrango icon not full one so replcae with full one,  and the small icon will be only for faviicon and whever u think, but the full logo will only be for stickyheader only
  All images work in Loveable Preview, but after exporting to GitHub and deploying to Firebase Hosting, image URLs such as:
  /assets/version1/.../site-icon.png
  are broken.
  Please check whether these assets are included in the GitHub export. If not, export all image assets into the repository and update image references so they work in a standard Vite/Firebase deployment.
  The website is deployed successfully, but the image files referenced under /assets/version1/... are missing after deployment.
  and the images allover whole web when someone rightclcik on it they can isntall the logo so it feels cheap so no one can touch liek try to udnerstadn no right clik left click works okay   
  AND ONE MOR THING AS U CAN SEE IN DOWN SIDE WHERE U SHOING THE WEB APP VERSIO  RUNNING ON V1.0.0 LOOKS BAD IN FOOTER THAT IS SO SIMPLE AND BAD LOOKIGN WE NEED SOEMTHN CREATIVE ADN ALSO AS THE V1.0.0 ALREADY DEPLYED WE ARE FIXEING SOME BUGS HERE SO AFTER TI UDATE THE VERSION TOO IF IM NOT WRONG OR MAYBE IT WILL BE AFTER BIG FIX V1.0.1 RIGHT? IF IM WRONG THEN UC AN DO, AND ALSO THE V AFTER BUG FIX IM GONNA REDPLOY N SAME [KVSARRANGO.WEB.APP](http://KVSARRANGO.WEB.APP)  ON SAME DOMAIN GOOGLE FIREBASE SO YEAH
  Also improve loading time I don't know after exporting and deploying on firebase it makes the web slow so keep the aggresive fast as before every image should laod and everything fast not lagging or loading pr. Dat not showed
  So everything has to be worked everything even after exporting and deploying on Google firebase everything has to be worked the whole web and yep completely polish..  
