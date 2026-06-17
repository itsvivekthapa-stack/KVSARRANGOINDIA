# Fix date bug + realtime + faster loads

## 1. Date showing one day earlier (17 June → 16 June)

`arrangement_date` is a Postgres `date` and arrives as the string `"2026-06-17"`. The code does `new Date("2026-06-17")` everywhere, which JavaScript parses as **UTC midnight**. On any device whose timezone is behind UTC (or on browsers/smartboards with odd TZ settings), that renders as the previous day. This is exactly the kind of bug `new Date(isoDateOnly)` causes.

**Fix:** add a tiny `parseDateOnly(str)` helper in `src/lib/utils.ts` that builds a **local** Date from `YYYY-MM-DD` (`new Date(y, m-1, d)`), and use it everywhere `arrangement_date` is formatted:

- `src/pages/Student.tsx` (3 spots: heading, active card, upcoming card, previous card)
- `src/pages/admin/Arrangements.tsx`
- `src/pages/admin/Dashboard.tsx`

`uploaded_at` / `scheduled_publish_at` are real timestamps — leave those with `new Date()`.

## 2. Real-time arrangement updates

Right now Student/Arrangements/Dashboard poll. Replace polling with Supabase Realtime so any upload, schedule change, or status flip appears instantly on every open device (smartboards included).

**Migration:**

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.arrangements;
ALTER TABLE public.arrangements REPLICA IDENTITY FULL;
```

**Client:** new hook `src/hooks/useArrangementsRealtime.ts` that subscribes to `postgres_changes` on `public.arrangements` and calls a passed-in `reload()`. Used by:

- `src/pages/Student.tsx` — remove the 20s `setInterval`; keep only the 1s countdown ticker (visibility-gated) and the realtime subscription. Still call `publishDueArrangements()` on mount and when a scheduled row's `scheduled_publish_at` passes (handled by existing `upcomingDue` effect).
- `src/pages/admin/Arrangements.tsx` — subscribe and refetch on change.
- `src/pages/admin/Dashboard.tsx` — subscribe and refetch counts on change.

Channel is created inside `useEffect` and removed on unmount (no render-loop leaks).

## 3. Loading speed

- `src/pages/admin/Arrangements.tsx`: replace `select("*")` with the explicit column list already used by the `Item` interface so payloads are smaller.
- `src/pages/Student.tsx`: drop the 20s polling interval (realtime replaces it). Keep visibility-gated 1s ticker.
- Skeletons are already in place; first paint stays the same but subsequent updates are push-based and feel instant.

No DB index changes — the previous migration already added the indexes the app uses.

## Files touched

- `src/lib/utils.ts` — add `parseDateOnly`
- `src/hooks/useArrangementsRealtime.ts` — new
- `src/pages/Student.tsx` — date helper, realtime, drop polling
- `src/pages/admin/Arrangements.tsx` — date helper, realtime, explicit columns
- `src/pages/admin/Dashboard.tsx` — date helper, realtime
- `supabase/migrations/<new>.sql` — enable Realtime on `arrangements`

## Not touched

Auth, RLS, storage, version system, header/footer, icons, security memory.

## Expected result

- 17 June stays 17 June on every device, regardless of timezone.
- Uploads/schedule changes appear on student smartboards and admin pages within ~1s with no reload.
- Admin and student pages stop doing redundant 20s polls.