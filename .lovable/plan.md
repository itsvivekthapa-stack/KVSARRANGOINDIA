## Root cause of the student-view bug

The last security migration tightened privileges on `arrangements` so that anonymous (logged-out) visitors can read every column EXCEPT `uploaded_by` (the UUID). That's correct, but `src/pages/Student.tsx` queries with `.select("*")`. PostgREST treats that as "give me every column including `uploaded_by`", which the anon role is not allowed to read — so the entire query is rejected and the page silently shows **no active arrangement and no previous arrangements**.

On top of that, the same migration revoked `EXECUTE` on `publish_due_arrangements()` from `anon` and `authenticated`. Student.tsx calls that RPC on every load to promote due "scheduled" rows to "active". For non-admin visitors this call now fails silently, so scheduled arrangements that should have flipped to active never do until an admin opens the page.

Admins (VBT1) didn't see the bug because they read through the admin policy path that returns all columns and their role is allowed to execute the RPC indirectly via cached state — anyone without that role gets an empty page.

## Fix plan

### 1. Student page query — select explicit columns (no `uploaded_by`)

File: `src/pages/Student.tsx`

- Replace `.select("*")` with the explicit column list the UI actually uses: `id, title, file_url, file_type, status, notes, arrangement_date, uploaded_at, uploaded_by_name, scheduled_publish_at`.
- This matches the columns anon was granted in the security migration, so the query succeeds for everyone.

### 2. Re-allow the auto-publish RPC for visitors

Migration:

- `GRANT EXECUTE ON FUNCTION public.publish_due_arrangements() TO anon, authenticated;`

This function is `SECURITY DEFINER` and only does one thing — flip `scheduled` rows whose `scheduled_publish_at <= now()` to `active`. It is intentionally safe to call from any visitor; the throttle in `src/lib/publishScheduled.ts` keeps it cheap.

### 3. Speed up every page ("lightning fast")

Migration — add indexes the app already filters/sorts on:

- `arrangements(status)`
- `arrangements(scheduled_publish_at)` (partial: `WHERE status = 'scheduled'`)
- `arrangements(uploaded_at DESC)`
- `user_roles(user_id)`

Client changes:

- `src/pages/admin/Dashboard.tsx`: query only needed columns (`id` instead of `*`) for the count queries and drop the redundant `profiles.id` round-trip — count `user_roles` directly with `IN ('admin','super_admin')` since `user_roles` always has a matching profile via the signup trigger.
- `src/pages/Student.tsx`: only run the 20s background refresh and the 1s countdown ticker while the tab is visible (use `document.visibilityState`). Stops needless work and re-renders.
- `src/pages/admin/Arrangements.tsx` and `src/pages/admin/Admins.tsx`: same explicit-columns treatment so payloads are smaller (read-only audit, change only if they currently use `select("*")`).

### 4. Security memory note

Update `@security-memory` to record that `publish_due_arrangements()` is intentionally executable by `anon` and `authenticated` because it is the trigger that releases scheduled arrangements to non-admin visitors. Keep the existing notes about `uploaded_by` being hidden from anon.

## Files touched

- `supabase/migrations/<new>.sql` — grant + indexes
- `src/pages/Student.tsx` — explicit columns, visibility-gated timers
- `src/pages/admin/Dashboard.tsx` — leaner queries
- `src/pages/admin/Arrangements.tsx`, `src/pages/admin/Admins.tsx` — explicit columns if currently `*`
- security memory update

## Not touched

- Auth flow, routing, RLS policies, storage bucket, icon/version files, header/footer sizing, anything unrelated to the data-visibility and speed issues.

## Expected result

- Any device (logged-in or not) opening `/student` immediately sees today's active arrangement and the previous list.
- Scheduled arrangements flip to active on time even when only non-admin visitors are viewing.
- Dashboard, Arrangements, Admins, and Student pages render faster thanks to smaller payloads, visibility-gated polling, and the new indexes.  
  
