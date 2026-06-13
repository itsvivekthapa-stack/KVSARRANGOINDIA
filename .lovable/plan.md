## Plan

1. **Fix the old-version-on-first-open bug**
  - Update Firebase hosting cache rules so `index.html`, `manifest.webmanifest`, `robots.txt`, `sitemap.xml`, and root icon files are not treated like long-lived static assets.
  - Keep only hashed build assets (`/assets/**`) cached for 1 year, because Vite filenames change on every build.
  - This prevents the browser/PWA from reopening stale HTML that still points to the old app bundle.
2. **Add a safe update check for already-open sessions**
  - Add a small frontend version marker file, for example `/app-version.json`.
  - Add a lightweight client-side checker that fetches it with `cache: "no-store"` when the app opens/resumes.
  - If the deployed version changed, refresh once automatically so users land on v1.0.3 without manually reloading.
3. **Fix Android + iOS home-screen icons**
  - Regenerate `favicon.png`, `apple-touch-icon.png`, `arrango-icon-192.png`, `arrango-icon-512.png`, and `arrango-icon-maskable-512.png` from the uploaded `SITE_ICON-5.png`.
  - Make the maskable Android icon use a safe padded layout and light background so Android launchers cannot crop it into a dark navy blob.
  - Add cache-busted icon URLs in `index.html` and `manifest.webmanifest` using a new version query.
  - Add manifest `id` and versioned icon paths so Android/iOS are forced to fetch the updated icon metadata after reinstall.
4. **Keep version display consistent**
  - Keep the visible footer badge at `v1.0.3`.
  - Make the new internal app-version marker also say `1.0.3`.

## Technical details

- Files likely changed: `firebase.json`, `index.html`, `public/manifest.webmanifest`, public icon PNGs, a new `public/app-version.json`, a small `src/lib/appVersion.ts`, and `src/main.tsx` or `src/App.tsx` to run the update check.
- No offline service worker will be added. This keeps the app simple and avoids stale PWA cache problems.
- After deploying to Firebase, returning users should stop seeing `v1.0.2` first and then `v1.0.3` only after reload.

Hey Cloud, Hey available, so as you can see here, there is two bugs right now. One bug is like version update. So this bug is very bad. Like I deployed again on the Google Firebase and after deploying it on the same domain, it should be show the new version without reloading. But what happening here, when we go to the website, I mean on the web app domain, it will stay on the old version, version 1.0.2. But actually what I want that it will be on version old. It will be on the version old, but what happening when we are going to the domain, it is on the version old. But when we reload it, then it goes to version 1.0.3. So we have to reload every time to get the new version. Why is it happening? Please fix this. I have shared you some images as well. And also the second issue I found was the FAV icon. In the browser, it is showing the Arango logo. But for the phone, I don't know what's going on. Even I uninstalled on both iOS and Android, but it is still the same FAV icon. So you must fix the both Android and iOS. Even after uninstalling and reinstalling, the icon remains same. So yeah, this is all the issues. Please fix both. And the version issue that we are facing right now, you should fix that as well. That we have to reload every time to get new version. It should be always on new version without reloading. I know it's maybe a browser cache or something else, but I don't need this. These two issues you should fix.The problem one that you are saying, the reloading version one, which is very bad because every time we have to reload, then we can only get the new version. This is not only one-time process, like you have the old version, you just reload it and you get the new version for forever. No, this is not like that. What the current situation is when we go to the URL, it is on the old version. We reload it and it will show the new version. But after leaving the website and reopen it, it will be the same as old. We have to reload and then use.