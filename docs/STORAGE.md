---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# STORAGE

> The three Lovable Cloud storage buckets, their access model, upload flow, and URL patterns. Verified 2026-07-19 against `storage.buckets` and `pg_policies` on `storage.objects`.

## 1. Buckets at a glance

| Bucket | Public | Size limit | MIME allowlist | Purpose |
|---|:---:|---|---|---|
| `arrangements` | ✅ | (none set) | (none set) | Published PDF/PNG arrangement sheets. Students hit these URLs directly. |
| `profile-media` | ❌ | (none set) | (none set) | User avatars and banners. Read via 1-hour signed URLs only. |
| `tutorials` | ❌ | (none set) | (none set) | Administration Walkthrough video. Read requires admin session; the `PremiumVideoPlayer` fetches a signed URL. |

Neither `file_size_limit` nor `allowed_mime_types` is set on any bucket today. **Logged for TECH_DEBT** — recommend a Phase-4 security pass to set explicit limits (e.g. 20 MB / `application/pdf,image/png,image/jpeg` for arrangements, 5 MB / `image/*` for profile-media, 300 MB / `video/mp4,video/webm` for tutorials).

## 2. Policies (verbatim from `pg_policies WHERE schemaname='storage'`)

### 2.1 `arrangements` (public bucket, admin-managed content)

- **SELECT** — implicit `PUBLIC` read because the bucket is public. No explicit `SELECT` policy is needed; the file URL is directly fetchable.
- **INSERT** `Admins upload arrangements` — `authenticated`, `bucket_id='arrangements' AND is_admin(auth.uid())`.
- **UPDATE** `Admins update arrangements files` — `public`, `bucket_id='arrangements' AND is_admin(auth.uid())`.
- **DELETE** `Admins delete arrangements files` — `public`, `bucket_id='arrangements' AND is_admin(auth.uid())`.

### 2.2 `profile-media` (private bucket, self-service)

Path convention: `<auth.uid()>/<filename>`. The first path segment is the user's UUID; `storage.foldername(name)[1]` extracts it.

- **SELECT** `Profile media readable by authenticated` — any authenticated user can read any file in the bucket (needed because avatars are shown to other admins on the `/admin/admins` page).
- **INSERT** `Users can upload to their own profile folder` — `authenticated`, `bucket_id='profile-media' AND auth.uid()::text = storage.foldername(name)[1]`.
- **UPDATE** `Users can update their own profile media` — same folder rule.
- **DELETE** `Users can delete their own profile media` — same folder rule.

Client fetches signed URLs via `supabase.storage.from('profile-media').createSignedUrl(path, 60*60)` — see `auth.tsx:44-52`. URLs expire in 1 hour and are re-signed on every session/profile refresh.

### 2.3 `tutorials` (private bucket, super_admin-managed)

- **SELECT** `Admins can read tutorials` — `authenticated`, `bucket_id='tutorials' AND is_admin(auth.uid())`. Both admins and super_admins can view.
- **INSERT** `Primary admin can upload tutorials` — `authenticated`, super_admin only.
- **UPDATE** `Primary admin can update tutorials` — super_admin only.
- **DELETE** `Primary admin can delete tutorials` — super_admin only.

## 3. Upload flows

### 3.1 Arrangement sheet upload — `Upload.tsx`

Standard `supabase.storage.from('arrangements').upload(...)`. On success:

1. `INSERT INTO public.arrangements(title, file_url, file_type, uploaded_by, uploaded_by_name, arrangement_date, status)` with `status='active'` or `status='scheduled'`.
2. `archive_old_active()` trigger downgrades any previously active row.
3. If the arrangement was generated (has a `run_id`), the client calls `apply_weekly_sub_counts(date, entries)` to rewrite the ledger for that date.

File URL stored in `arrangements.file_url` is the public URL from Supabase (`https://<project>.supabase.co/storage/v1/object/public/arrangements/...`) — students fetch it directly without a session.

### 3.2 Profile media — `Profile.tsx`

Client uploads to `<auth.uid()>/avatar-<ts>.jpg` (or banner). `profiles.avatar_url` / `profiles.banner_url` store the **object path** (not a signed URL). Signing is done client-side on every profile read (see AUTHENTICATION.md §3).

### 3.3 Tutorial video — `TutorialUpload.tsx`

Large-file uploads (up to ~200 MB) use resumable **tus** via `tus-js-client` against Supabase's tus endpoint. Rationale: HTTP multipart PUT fails on flaky school-network uploads at that size. Only super_admin can reach this route. On completion, the object path is recorded in `app_settings` under a known key so `Tutorial.tsx` can sign a fresh URL for playback.

## 4. Signed URL patterns

| Situation | Pattern | Lifetime |
|---|---|---|
| Avatar / banner display | `createSignedUrl(path, 3600)` on load | 1 hour |
| Tutorial playback | `createSignedUrl(path, 3600)` on player mount | 1 hour |
| Arrangement sheet (student page) | direct public URL, no signing | permanent while row exists |

Signed URLs are never persisted to the DB — always regenerated. This means clock skew or bucket policy changes don't leak long-lived tokens.

## 5. Path conventions

| Bucket | Path template | Example |
|---|---|---|
| `arrangements` | `<yyyy-mm-dd>_<slug>.<ext>` | `2026-07-17_arrangement.pdf` |
| `profile-media` | `<user_uid>/<kind>-<ts>.<ext>` | `9c9c…/avatar-1721385000.jpg` |
| `tutorials` | `walkthrough/<label>-v<n>.mp4` | `walkthrough/administration-v1.mp4` |

Kept intentionally flat — no per-tenant nesting, because there's only one tenant today. When multi-school lands, prefix every path with `<school_id>/` and update RLS accordingly.

## 6. Known limitations & risks

1. **No size/MIME limits** on any bucket. A malicious admin could upload arbitrary content. Logged for `SECURITY.md` and TECH_DEBT.
2. **Regular admins can download the tutorial video** and redistribute it (bucket SELECT allows all admins, not just super_admin). Trade-off: needed so the walkthrough is actually watchable by the audience it's for. Documented, not a bug.
3. **No lifecycle rules.** Old arrangement PDFs accumulate indefinitely. Not urgent; storage cost is negligible at current scale. Logged for KNOWN_LIMITATIONS (Phase 5).
4. **`profile-media` SELECT is bucket-wide for any authenticated user.** Any admin can enumerate other admins' avatars/banners. Intended (admin roster page shows them), but worth noting.
