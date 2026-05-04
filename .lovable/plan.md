## 1. Visual redesign (match uploaded mockups)

**Color palette** — replace royal blue with KVS maroon + sun gold:

- `--primary` → maroon `0 60% 32%` (deep KVS red-brown)
- `--accent` → warm gold `36 80% 55%` (logo sun)
- `--background` → ivory `42 45% 96%` (cream)
- `--foreground` → near-black ink (kept)
- Sidebar → deep maroon (replaces navy)
- Subtle dotted pattern background on landing page (matches mockup)
- Big dark filled buttons (charcoal) for primary CTA buttons (sign in, upload), gold for secondary highlights
- Marrhon footer band on landing/auth (as in screenshots) holding the credit line

**Typography & cards** — keep Fraunces serif for headings, tighten role cards to match mockup (icon chip top-left, big serif title bottom, arrow top-right).

## 2. Sticky site header

Update `SiteHeader` so it appears on **every public page** (home, student, auth) with:

- KVS logo + "KVS Arrangement / PM SHRI KVS NO. 2" subtitle (clickable → home)
- Right-side nav links: **Student** | **Admin** (Admin pill highlighted when active)
- Backdrop blur + maroon hairline + gold rule
- Add to `Index.tsx`, `Student.tsx`, `Auth.tsx`

Inside admin console: separate `AdminLayout` already has its own header — leave it (KVS logo only, no PMSHRI).

## 3. Logo policy

- **Home page only**: KVS emblem + PMSHRI badge side-by-side in hero
- **All other pages** (Student, Auth, Admin console, Forgot/Reset): KVS emblem only
- Add PMSHRI logo asset (`src/assets/pmshri-logo.png`) from upload
- Logo always links to `/`

## 4. Password input

- New `PasswordInput` component with eye/eye-off toggle (lucide `Eye` / `EyeOff`)
- Used in: Auth (sign-in & sign-up), ResetPassword (both fields)

## 5. Credit line hover behavior

- Default text: *"Developed & Programmed by Vivek Thapa and Nikunj Kumar"*
- Email addresses **shown only on hover** of each name (tooltip via shadcn `Tooltip`, or expand-on-hover inline reveal)
- Maroon footer band background on landing/auth pages

## 6. Dashboard cleanup

- Remove the "Recent activity" card from `admin/Dashboard.tsx`
- Remove the "Activity Logs" link from the AdminLayout sidebar nav
- Keep the underlying `activity_logs` table & `logActivity()` calls (used internally for audit)
- Expand "Active arrangement" card to full width to fill the freed space

## 7. Admin approval workflow (NEW)

**Database migration:**

- Add `'pending_admin'` value to `app_role` enum
- New signups (after the very first super-admin) automatically receive `pending_admin` role via updated `handle_new_user()` trigger
- `is_admin()` returns false for `pending_admin` (so they can sign in but cannot reach admin pages — they'll see the existing "Access not permitted" screen, with a friendlier "Awaiting approval" message)
- New RLS policies allow super admins to update roles from `pending_admin` → `admin`, and delete pending rows

**UI** — inside **Manage Admins** tab (`pages/admin/Admins.tsx`):

- New top section "Pending requests" listing every `pending_admin` (name, email, joined date) with **Approve** / **Reject** buttons (matches the uploaded "Pending Teacher" screenshot exactly)
- Approve → updates role to `admin` + `logActivity`
- Reject → deletes the role row + (optionally) the profile
- Existing "Add administrator" form & current-admins list stay below
- Super admins are never affected; only rows with `role='pending_admin'` appear here

The standalone `/admin/super-admin` page (which already had a similar widget) is removed and its sidebar link deleted to keep one source of truth.

## 8. Forgot password — free email that works everywhere

- Already have `/forgot-password` and `/reset-password` pages calling `supabase.auth.resetPasswordForEmail`
- Supabase **sends recovery emails for free out of the box** (Supabase default mailer, no extra service or API key needed) — works identically on Lovable preview, localhost, and Firebase Hosting
- Action required from user (one-time): in backend Auth Settings, add Firebase URL(s) to **Site URL** + **Redirect URLs** allowlist (e.g. `https://your-app.web.app`, `https://your-app.firebaseapp.com`, `http://localhost:5173`). I'll document this in `DEPLOY.md`
- No paid service, no domain setup, no Lovable Emails infra required for this scope

## 9. Responsive & smoothness pass

- Verify breakpoints: 320px (mobile) → 768 (tablet) → 1024 (laptop) → 1920+ (smartboard / TV)
- All pages get `container` + responsive padding, fluid type (`text-3xl sm:text-4xl lg:text-5xl 3xl:text-6xl`)
- Add page-level fade/slide transitions, button hover lifts, smooth focus rings
- Respect `prefers-reduced-motion` (already set up)
- Test sign-in card, role cards, dashboard grid, Admins list at smallest mobile width

## 10. Files to change

```text
src/index.css                 → maroon/ivory palette, dotted bg utility, footer band
tailwind.config.ts            → ensure new tokens exposed
src/components/SiteHeader.tsx → sticky w/ Student/Admin nav, logo→home
src/components/Brand.tsx      → optional PMSHRI mode for home only
src/components/CreditLine.tsx → hover-reveal emails
src/components/PasswordInput.tsx (new)
src/components/AdminLayout.tsx → drop Activity nav item
src/pages/Index.tsx           → new hero w/ KVS+PMSHRI, refreshed cards, sticky header
src/pages/Student.tsx         → sticky header, palette pass
src/pages/Auth.tsx            → PasswordInput, sticky header, footer band
src/pages/ForgotPassword.tsx  → palette pass
src/pages/ResetPassword.tsx   → PasswordInput, palette pass
src/pages/admin/Dashboard.tsx → remove Recent Activity card
src/pages/admin/Admins.tsx    → Pending requests section
src/pages/admin/SuperAdmin.tsx → delete (folded into Admins)
src/App.tsx                   → drop /admin/super-admin & /admin/activity routes
DEPLOY.md                     → add Firebase URL allowlist instructions
supabase migration            → add pending_admin enum + trigger + RLS
src/assets/pmshri-logo.png    → new asset
```

## What I will NOT touch

- `src/integrations/supabase/{client,types}.ts` (auto-generated)
- `supabase/config.toml` project settings
- Storage bucket / arrangement upload logic
- Existing `activity_logs` table (kept, still written to)

Approve to proceed and I will run the migration first, then ship the code in one pass.  
  
as i given in imag i need need thaet type of icon and ui/ux