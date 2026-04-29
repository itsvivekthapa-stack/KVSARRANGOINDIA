# Implementation Plan

## 1. Footer credit — combined single line
Update `src/components/SiteFooter.tsx` to a single sentence:
> Developed & Programmed by **Vivek Thapa** (itsvivekthapa@gmail.com) and **Nikunj Kumar** (nikunj.010218@kvsrodelhi.in)

Both emails are clickable `mailto:` links. Same small, muted, professional style. Remove the pipe-separated two-line variant. Apply the same line in `src/components/AdminLayout.tsx` footer and `src/pages/Auth.tsx` so it's consistent everywhere.

## 2. Google login that works ANYWHERE (Firebase, localhost, custom domain)
Currently the app uses Lovable-managed Google OAuth via `@lovable.dev/cloud-auth-js`, which routes through `oauth.lovable.app` and only allows lovable.app + custom domains registered in Lovable. That's why exporting to Firebase produces a 404.

**Fix:** switch Google sign-in to **direct Supabase OAuth** using **your own Google Cloud OAuth client**. Supabase will then accept any redirect URL you whitelist in your Google Cloud Console + Supabase auth settings — so it works on Firebase Hosting, `http://localhost:5173`, and the lovable preview.

Steps:
- **You (one-time setup in Google Cloud Console):**
  1. Create OAuth 2.0 Client ID (Web application).
  2. Authorized JavaScript origins: your Firebase URL (e.g. `https://your-app.web.app`), `http://localhost:5173`, the lovable preview URL.
  3. Authorized redirect URI: `https://lwvjumzmbcrtrhpuogwu.supabase.co/auth/v1/callback` (this is your backend's callback — same one regardless of where the frontend is hosted).
  4. Copy Client ID + Client Secret.
- **I will:**
  1. Use the Configure Social Auth tool to enable native Supabase Google provider with your Client ID/Secret (you paste them into a secure prompt).
  2. Replace `lovable.auth.signInWithOAuth("google", ...)` in `src/pages/Auth.tsx` with `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: \`${window.location.origin}/admin\` } })`.
  3. Remove the `@/integrations/lovable` import from Auth.tsx (file stays for compatibility but is no longer used).
  4. Result: redirect goes Frontend → Google → Supabase callback → back to your frontend's `/admin`, regardless of where the frontend is hosted.

## 3. Forgot password feature
- Add a "Forgot password?" link on `src/pages/Auth.tsx` (sign-in mode).
- New page `src/pages/ForgotPassword.tsx`: email input → `supabase.auth.resetPasswordForEmail(email, { redirectTo: \`${window.location.origin}/reset-password\` })`.
- New page `src/pages/ResetPassword.tsx` (public route): detects `type=recovery` in URL hash, shows new-password form, calls `supabase.auth.updateUser({ password })`, then redirects to `/admin`.
- Register both routes in `src/App.tsx`.
- Both pages use the same institutional card design as Auth.tsx.

## 4. Stay signed in across tab close / refresh (~30 days)
- Supabase client already uses `localStorage` + `autoRefreshToken: true` — sessions already persist across tab closes by default. Refresh tokens are long-lived (30+ days) on Supabase.
- The actual fix needed: in `src/pages/Auth.tsx`, the `useEffect` already redirects to `/admin` if a session exists. I'll verify it doesn't flash the login form by gating render on `loading`.
- In `src/lib/auth.tsx`, ensure `loading` stays true until both session AND role are loaded so AdminLayout doesn't bounce.
- Sign-out still works as expected (clears session).

## 5. Premium, professional animations (no "cringe")
Subtle, restrained, institutional. Add to `tailwind.config.ts` keyframes/animations + use throughout:
- `fade-up` (12px translate, 400ms cubic-bezier(0.22, 1, 0.36, 1)) — page enters
- `fade-in-soft` (300ms) — cards
- Staggered entry on hero items via small inline delays (50ms, 100ms, 150ms)
- Hover: cards lift with `transition-all duration-300 ease-out` (already present, refined)
- Gold rule: subtle shimmer on first paint only
- Buttons: spring-feel scale on press (`active:scale-[0.98]`)
- Route transitions: `animate-fade-up` on each page main wrapper
- Reduced-motion respected via `@media (prefers-reduced-motion)` in `src/index.css`

No bouncy/elastic effects. No emojis. No gradient sweeps on text.

## 6. Responsive polish (phone → smartboard/TV)
Audit and tune breakpoints across Index, Auth, AdminLayout, all admin pages:
- Add `2xl` and `3xl` (custom 1920px) breakpoints in `tailwind.config.ts` so layouts scale up nicely on smartboards/TVs (cap content widths, increase typography one notch).
- Hero typography: bump to `xl:text-7xl 2xl:text-8xl`.
- Admin sidebar: already collapses to sheet on mobile — verify touch targets ≥44px.
- Tables in Arrangements/Activity/Admins: wrap in `overflow-x-auto` if not already.
- Test viewport sizes mentally: 360, 768, 1280, 1920, 3840 (TV/smartboard).

## 7. Firebase Hosting export readiness
- Add `public/_redirects` equivalent for Firebase: create `firebase.json` with SPA rewrites so deep links work after deploy.
- Add a short `DEPLOY.md` with the exact steps:
  1. Export to GitHub → clone → `npm install` → `npm run build` → `firebase deploy --only hosting`.
  2. Reminder to add Firebase URL to Google Cloud Console authorized origins + Supabase redirect URLs (handled in step 2).
- Confirm `.env` values (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) are baked into the build — they will be, since Vite inlines `VITE_*` vars at build time. So backend keeps working from any host.

---

## Order of execution
1. Footer wording (small, instant win).
2. Forgot/Reset password pages + route + link.
3. Persistent session polish in `auth.tsx` and Auth page.
4. Animation refinements + responsive scale-up tokens.
5. `firebase.json` + `DEPLOY.md`.
6. **Last:** Switch Google OAuth to your own credentials (requires you to paste Client ID + Secret via the secure secret prompt — I'll trigger that during implementation and pause until you paste them).

## What you will need to provide during implementation
- **Google OAuth Client ID** and **Google OAuth Client Secret** from Google Cloud Console (I'll show a secure form — you paste, I never see them).
- That's it. Everything else I handle.

## What stays the same
- Database, storage, RLS policies, edge functions — untouched.
- Email/password sign-in — untouched, keeps working.
- Existing admin pages and arrangement upload flow — untouched.
