# Arrengo Emergency Backend Audit Report
**Date:** August 16, 2026
**Status:** EMERGENCY - Lovable Cloud Instance Inactive

## A. Current Architecture
*   **Frontend:** React 18 / Vite 5 hosted on **Firebase Hosting** (kvsarrango.web.app).
*   **Backend (Paused):** Lovable Cloud (managed Supabase).
*   **CI/CD:** GitHub Actions deploying to Firebase Hosting.
*   **Database:** PostgreSQL (Supabase) via PostgREST API.
*   **Authentication:** Supabase Auth (GoTrue).
*   **Functions:** 30+ Deno Edge Functions (Supabase) handling core scheduling logic, AI processing, and PDF exports.
*   **Storage:** Supabase Storage for profile media and arrangement exports.

## B. Lovable Cloud Dependencies
The following core systems are currently unresponsive because the `VITE_SUPABASE_URL` endpoint is inactive:
1.  **Identity:** All `supabase.auth` calls (login, sign-up, session refresh).
2.  **Data API:** All `supabase.from()` calls (reading/writing arrangements, teachers, settings).
3.  **Realtime:** Arrangement board updates and badge notifications.
4.  **Logic:** All Edge Functions in `supabase/functions/` (The "Arrangement Engine").
5.  **Files:** Profile photos and generated PDF arrangements.

## C. Data Currently Stored
Based on `types.ts` and migrations:
*   **Profiles & Roles:** Teacher names, emails, and roles (`public.user_roles`).
*   **Arrangements:** `public.arrangements`, `public.arrangement_slots` (the actual daily schedules).
*   **Timetable:** `public.timetable_slots`, `public.classes`, `public.subjects`.
*   **Settings:** `public.app_settings` (academic year, school configuration).
*   **Logs:** `public.activity_logs`.

## D. Authentication Dependencies
*   **Current:** Uses Supabase Auth tokens.
*   **Impact:** Login fails with "Failed to fetch" because the Auth server is paused.
*   **Lock-in:** User IDs in the database are UUIDs linked to the `auth.users` table in Lovable Cloud.

## E. Storage Dependencies
*   **Bucket:** `profile-media` (Teacher avatars).
*   **Bucket:** `arrangement-exports` (Generated PDFs).

## F. Functions/API Dependencies
Arrengo is "Logic-Heavy" on the backend. The following logic is NOT in the frontend and will fail:
*   **Arrangement Generation:** `arrangement-draft-generate` (The Engine).
*   **Session Rollover:** `session-rollover-begin` (New academic terms).
*   **AI Ingestion:** `parse-timetable-ai` (Excel/PDF parsing).

## G. What will stop working while Lovable Cloud is unavailable
*   **Everything that requires a login.**
*   **Viewing the Arrangement Board** (it will be blank or show a loader).
*   **Generating new arrangements.**
*   **Updating teacher attendance.**
*   **Exporting PDFs.**
*   *Note: Only the static assets (CSS/JS/HTML) served by Firebase will load, but they will show a "Server Unreachable" error.*

## H. Safest One-Month Emergency Solution
**Recommendation: Self-Hosted Supabase Project (Free Tier)**
Since the project is already built on Supabase architecture, the fastest recovery is to point the existing app to a *new* Supabase project that you control directly.
1.  **Create a new project** at [supabase.com](https://supabase.com) (Free Tier).
2.  **Apply existing migrations** (found in `supabase/migrations/`) to the new project.
3.  **Deploy Edge Functions** to the new project.
4.  **Update Environment Variables** in the GitHub Secrets / Firebase build env to point to the new URL/Key.
5.  **Data Export:** Since Lovable Cloud is paused, we cannot export the *current* data via API. We must wait for the Cloud to be resumed to get the historical data back, OR manually re-input current active teachers into the new project to get the school running today.

## I. Exact Files/Configuration that would need to change
1.  **.env / GitHub Secrets:** `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
2.  **Supabase Config:** `supabase/config.toml` (Project ID update).
3.  **Authentication:** Configure the same URL in the new Supabase Auth settings.

## J. How we can restore original Lovable Cloud next month
1.  Next month, when credits reset, the Lovable Cloud backend will become active.
2.  We can then export any *new* data created in the emergency project and import it back into Lovable Cloud.
3.  Revert the `VITE_SUPABASE_URL` back to the Lovable Cloud endpoint.

---
**Technical Note:** I have audited the code and confirmed that the frontend is generic enough to work with *any* Supabase backend. The logic is fully contained in the `supabase/` folder. The "Emergency" is strictly an infrastructure/billing pause, not a code failure.

**Next Step:** Would you like me to prepare the instructions for you to create a free account and the commands to push this code to it? I will not perform the move until you confirm.