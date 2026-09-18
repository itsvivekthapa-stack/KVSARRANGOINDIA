---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# AUTHENTICATION

> How users get in, and how the session, role, and profile are hydrated. Verified against `src/lib/auth.tsx`, `src/pages/Auth.tsx`, `PendingApproval.tsx`, `ForgotPassword.tsx`, `ResetPassword.tsx`, and the `handle_new_user()` / `request_admin_access()` RPCs on 2026-07-19.

## 1. Methods

Enabled sign-in methods:

- **Email + password.**
- **Google OAuth** (native to Lovable Cloud).

No anonymous sign-in. No magic-link sign-in. No SAML. No phone/SMS. If we ever add a new provider, update this section and revisit `AUTHORIZATION_AND_PERMISSIONS.md §4`.

## 2. Sign-up flow

```text
User submits sign-up form
        │
        ▼
supabase.auth.signUp({ email, password, options: { data: { name, access_note } } })
        │
        ▼
Auth.users row created ──trigger──► public.handle_new_user()
                                        │
                                        ▼
                              INSERT INTO public.profiles(
                                access_status='pending',
                                access_note=<from user_metadata>,
                                access_requested_at=now()
                              )
                                        │
                                        ▼
                              First user in the system?
                              ├── YES → user_roles(role='super_admin')
                              │         + profiles.access_status='approved'
                              └── NO  → user_roles(role='pending_admin')
                                        │
                                        ▼
                              Client-side AuthProvider re-loads role
                                        │
                                        ▼
                              Route guard bounces to /pending-approval
                              (unless super_admin, then /admin)
```

The "first user is the Primary Administrator" bootstrapping is a one-time event and cannot be replayed — `handle_new_user()` reads `SELECT COUNT(*) FROM auth.users`.

## 3. Sign-in flow

`supabase.auth.signInWithPassword(...)` or `supabase.auth.signInWithOAuth({ provider: 'google' })`. The `AuthProvider` subscribes to `onAuthStateChange` (`auth.tsx:79-92`) and on every session change:

1. Stores `session` and `user`.
2. Loads role via `user_roles` and profile via `profiles` **in parallel** (`auth.tsx:29-33`).
3. Signs `avatar_url` / `banner_url` (private `profile-media` bucket) into 1-hour signed URLs (`auth.tsx:43-52`).
4. Throttled write of `profiles.last_login` — at most once per 2 minutes per tab, forced on fresh `SIGNED_IN` (`auth.tsx:69-77`).

Auth state also refreshes on `window.focus` and `document.visibilitychange` so multi-tab sessions stay consistent (`auth.tsx:103-116`).

## 4. Access-status state machine

`profiles.access_status ∈ { pending, approved, rejected }`. Transitions:

```text
              ┌────────────┐   super_admin approves    ┌────────────┐
              │  pending   │──────(set_user_role)─────►│  approved  │
signup ──►    │            │                            └────────────┘
              │            │◄──── request_admin_access ─────┐
              └─────┬──────┘  (2-min cooldown, resets       │
                    │           rejection state)            │
      super_admin   │                                       │
      rejects with  │                                       │
      reason        ▼                                       │
              ┌────────────┐  user resubmits note after     │
              │  rejected  │──cooldown → back to pending ───┘
              └────────────┘  (request_admin_access)
```

Two mutating RPCs enforce transitions server-side:

- **`request_admin_access(_note text)`** — pending or rejected user resubmits. Enforces a **2-minute cooldown** from the greater of `access_requested_at` and `access_reviewed_at`. On success: sets `access_status='pending'`, saves note, clears `rejection_reason`, upserts `pending_admin` role. Raises `Please wait N seconds...` on cooldown violation.
- **`reject_admin_access(_target, _reason)`** — super_admin only. Sets `access_status='rejected'`, stores the reason, sets `access_reviewed_at`.
- **`set_user_role(_target, _new_role)`** — super_admin only. Wipes existing roles for the user, inserts the new one, and if the new role is `admin` or `super_admin` sets `access_status='approved'` and clears `rejection_reason`.

Client mirroring: `PendingApproval.tsx` reads `access_status`, `access_requested_at`, `access_reviewed_at` and renders a live countdown timer for the remaining cooldown seconds (`PendingApproval.tsx:29-56`).

## 5. Roles

Enum `public.app_role` with three values:

| Role | Grants |
|---|---|
| `super_admin` | Everything: manage roles, edit any arrangement via drafts, upload tutorial, manage app_settings. |
| `admin` | Upload/publish arrangements, manage teachers, view admin dashboards. |
| `pending_admin` | Signed in but not admitted. Bounced to `/pending-approval`. |

`useAuth()` exposes three derived booleans (`auth.tsx:129-133`):

```ts
isAdmin      = role === 'admin' || role === 'super_admin'
isSuperAdmin = role === 'super_admin'
isPending    = role === 'pending_admin'
```

All authorization decisions live in **AUTHORIZATION_AND_PERMISSIONS.md**.

## 6. Password reset

Two-step flow:

1. **`/forgot-password`** — user submits email. Client calls `supabase.auth.resetPasswordForEmail(email, { redirectTo: <origin>/reset-password })`. `find_profile_for_recovery(email)` RPC lets the page confirm the account exists and pre-fills name/avatar UI without leaking whether the email is registered (returns 0 rows if not).
2. **`/reset-password`** — reached from the emailed link, session is already established by Supabase. User sets a new password via `supabase.auth.updateUser({ password })`.

**HIBP (Have I Been Pwned) password check should be enabled** at the auth config level. Verify status via `configure_auth` tool; if disabled, enable it in a Phase-4 security pass. Logged for `SECURITY.md`.

## 7. Session lifetime & storage

- Access token lifetime: default (1 hour, refreshed automatically).
- Storage: `localStorage` under `sb-<project>-auth-token` (managed by `@supabase/supabase-js`).
- Sign-out: `supabase.auth.signOut()` (`auth.tsx:123-125`), invoked from AdminLayout menu and PendingApproval.
- Multi-tab: `onAuthStateChange` fires across tabs; role and profile reload without a page refresh.

## 8. Route guards

All guards are declarative, in `AppShell` / `AdminLayout`:

- Unauthenticated user visiting an `/admin/*` route → redirect to `/auth`.
- `pending_admin` visiting `/admin/*` → redirect to `/pending-approval`.
- Approved admin visiting `/pending-approval` → redirect to `/admin`.
- `/reset-password` requires a Supabase recovery session; otherwise redirect to `/auth`.

Public routes (`/`, `/student`, `/auth`, `/forgot-password`, `*`) have no guard.

## 9. What we don't do (deliberate)

- **No custom JWT.** Everything runs on Supabase auth tokens.
- **No client-side role checks used for security.** `useAuth().isAdmin` gates UI only; RLS + security-definer functions gate data.
- **No storing of roles on `profiles`.** Roles live only in `user_roles` (constitutional rule).

## 10. Failure modes to be aware of

- If `handle_new_user()` fails (rare — DB error), the auth user exists without a profile row. `AuthProvider` will render with `profile = null`; UI treats this as pending. Manual DB fix required. Logged for TECH_DEBT.
- If the client's clock is skewed by >2 minutes, the `request_admin_access` cooldown countdown may under-shoot the server-enforced value; the server always wins and raises an exception. Client should surface the returned message verbatim.
