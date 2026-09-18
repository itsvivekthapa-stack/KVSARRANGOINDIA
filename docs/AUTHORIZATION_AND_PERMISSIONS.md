---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# AUTHORIZATION AND PERMISSIONS

> Who can do what, enforced at three layers: **UI guard**, **RLS policy**, and **security-definer RPC**. If a rule is enforced only in the UI, it is not enforced. Verified 2026-07-19 against `pg_policies`, the RPC bodies listed in **API_DOCUMENTATION.md**, and `src/lib/auth.tsx`.

## 1. Roles (canonical definition)

| Role | Set by | Purpose |
|---|---|---|
| `super_admin` | Bootstrap (first user) or by another super_admin via `set_user_role` | Primary Administrator. Only role that can edit others' arrangements, manage roles, or upload/delete the tutorial video. |
| `admin` | Promoted from `pending_admin` via `set_user_role` | Normal admin. Uploads and publishes own arrangements, manages teachers/timetable. |
| `pending_admin` | Assigned automatically at signup (`handle_new_user()`) | Signed in but not yet approved. Cannot reach any `/admin/*` route. |

Rules live only in `user_roles` (row per `(user_id, role)`) — never on `profiles`. Constitutional rule H4 (see ENGINEERING_CONSTITUTION.md).

## 2. Server-side check primitives

Two security-definer functions are the only correct way to check a role from SQL:

```sql
public.has_role(_user_id uuid, _role app_role) RETURNS boolean
public.is_admin(_user_id uuid)               RETURNS boolean   -- admin OR super_admin
```

Both are `STABLE SECURITY DEFINER SET search_path = public`. Every RLS policy and every mutating RPC calls one of these — no policy queries `user_roles` directly (that would break the recursion-safety contract).

## 3. Capability matrix

**Legend:** ✅ allowed, ❌ blocked, 👁️ read only.

| Capability | anon | authenticated | pending_admin | admin | super_admin |
|---|:---:|:---:|:---:|:---:|:---:|
| View published Student page (`/`, `/student`) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read `arrangements` (any status) | 👁️ published only | 👁️ published only | 👁️ published only | ✅ | ✅ |
| Read `app_settings` | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read `teachers`, `timetable_versions`, `teacher_aliases` | ✅ | ✅ | ✅ | ✅ | ✅ |
| Sign up / sign in | ✅ | — | — | — | — |
| Request admin access (`request_admin_access`) | ❌ | ✅ (self, 2-min cooldown) | ✅ | ❌ (already admin) | ❌ |
| Read own profile | ❌ | ✅ | ✅ | ✅ | ✅ |
| Read all profiles | ❌ | ❌ | ❌ | ✅ | ✅ |
| Update own profile | ❌ | ✅ (see §7 caveat) | ✅ | ✅ | ✅ |
| Access `/admin/*` routes | ❌ | ❌ | ❌ (bounced to /pending-approval) | ✅ | ✅ |
| Upload arrangement (`arrangements` INSERT + storage upload) | ❌ | ❌ | ❌ | ✅ | ✅ |
| Publish scheduled arrangements (`publish_due_arrangements`) | ❌ | ❌ | ❌ | ✅ | ✅ |
| Edit weekly-count ledger (`apply_weekly_sub_counts`, `reset_weekly_sub_counts`) | ❌ | ❌ | ❌ | ✅ | ✅ |
| Read/edit `arrangement_runs` | ❌ | ❌ | ❌ | ✅ | ✅ |
| Read/edit `teachers`, `teacher_aliases`, `timetable_versions` | 👁️ | 👁️ | 👁️ | ✅ | ✅ |
| Read `activity_logs` | ❌ | ❌ | ❌ | ✅ | ✅ |
| Open / publish / discard arrangement draft | ❌ | ❌ | ❌ | ❌ | ✅ |
| Approve / reject pending admins (`set_user_role`, `reject_admin_access`) | ❌ | ❌ | ❌ | ❌ | ✅ |
| Write `app_settings` | ❌ | ❌ | ❌ | ❌ | ✅ |
| Upload/delete tutorial video | ❌ | ❌ | ❌ | ❌ | ✅ |
| Upload/replace timetable via edge function | ❌ | ❌ | ❌ | ✅ | ✅ |

## 4. Storage bucket permissions

Enforced by policies on `storage.objects` (see **STORAGE.md** for full policy text):

| Bucket | Read | Write |
|---|---|---|
| `arrangements` (public) | anyone | admin/super_admin |
| `profile-media` (private) | any authenticated user (any file), via signed URLs | user can only write to `<their-uid>/...` |
| `tutorials` (private) | any admin/super_admin | **super_admin only** |

## 5. UI-layer guards (defence in depth)

UI guards are **cosmetic** — they hide controls and redirect, but never grant access. RLS/RPC enforcement is what actually secures the data.

- Route guards (see AUTHENTICATION.md §8).
- `PageHeader` / `AdminLayout` conditionally render admin controls based on `useAuth().isAdmin` / `.isSuperAdmin`.
- `ArrangementDraft.tsx` is only linked from `Arrangements.tsx` for `isSuperAdmin` — but even if a regular admin navigated to the URL, the `open_arrangement_draft` RPC would raise `Only the primary administrator can open drafts`.

## 6. Privilege-escalation prevention (constitutional H2)

- Roles are never written directly from the client. `set_user_role` is a security-definer RPC that requires the caller to already be `super_admin`, and it wipes existing roles for the target before inserting the new one — no additive privilege attack.
- `handle_new_user` runs as SECURITY DEFINER with a locked `search_path` — user metadata cannot inject SQL. Access status is set by the trigger, not by the client's input.
- Client-side role checks (`useAuth().isAdmin`) are never used as the sole gate for a mutating operation.

## 7. Known permission gaps (documented, not silently fixed)

1. **`profiles UPDATE own` policy has no `WITH CHECK`** — a hostile authenticated user could `UPDATE profiles SET access_status = 'approved' WHERE id = auth.uid()` and bypass approval. It would grant no admin capabilities on its own (roles live in `user_roles`, which the user cannot write), but it would make the pending-approval UI misrepresent state and could confuse a super_admin's inbox. **Logged for `SECURITY.md`** and the Phase-4 security pass. Recommended fix: add a `WITH CHECK` clause that pins `access_status`, `rejection_reason`, `access_requested_at`, `access_reviewed_at` to their `OLD.*` values.
2. **No RLS-level constraint that a `pending_admin` user cannot INSERT a `pending_admin` role for themselves.** In practice this only ever happens via `request_admin_access`, which is safe. But `user_roles` INSERT policies should be audited during Phase 4 to confirm no client-side path exists. Logged.
3. **Tutorial bucket read is `admin OR super_admin`** — regular admins can watch the tutorial (intended), and can also download it via signed URL and redistribute (not intended). Low risk, but noted.

## 8. Changing permissions

When you add a new table or capability:

1. Decide the intended actor(s).
2. Add the four-step migration block: `CREATE TABLE → GRANT → ENABLE RLS → CREATE POLICY` (see ENGINEERING_CONSTITUTION H1).
3. If a check needs `super_admin`, use `has_role(auth.uid(), 'super_admin'::app_role)`.
4. If it needs any admin, use `is_admin(auth.uid())`.
5. Add a row to §3 of this file in the same commit.
6. Add a row to §4 if it touches storage.
7. Add or update the RPC entry in **API_DOCUMENTATION.md**.

No permission change ships without updating this doc. That is not a suggestion.
