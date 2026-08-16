# Arrengo Emergency Data & Migration Strategy
**Date:** August 16, 2026
**Project:** KVS Arrango (Emergency Infrastructure Response)

## I. Technical Verification (Based on Audit)

1.  **Can Lovable Cloud be exported later?**  
    Yes. Once credits reset next month, the Supabase instance will resume. We can then use `supabase db pull` or standard PostgreSQL export tools to retrieve all historical data.
2.  **What technology is used?**  
    It is standard **PostgreSQL 15+** managed via the **Supabase** platform.
3.  **Supabase Compatibility?**  
    100%. The project uses standard Supabase Auth, Storage, Edge Functions, and RLS policies.
4.  **Schema & Data Export?**  
    The **Schema** is already safe in your repository (under `supabase/migrations/`). **Data** is currently locked in the paused cloud, but will be exportable as soon as the account is active.
5.  **Auth/Storage Migration?**  
    **Auth Users** cannot be exported while the server is paused. Users in the new project would need to sign up again (or be created by admin). **Storage files** are also locked until the instance resumes.
6.  **Edge Functions?**  
    Yes. They are standard Deno functions. They can be deployed to any Supabase project using the Supabase CLI.
7.  **Lovable Cloud Specifics?**  
    The only "locked" feature is the **AI Gateway** (if configured via Lovable). We would switch to direct LLM keys (OpenAI/Anthropic) for the emergency month.
8.  **Data Loss if Fresh Start?**  
    You lose **zero** historical data (it stays safe in the paused cloud). You only lose **convenience** (teachers have to re-register, and historical arrangements won't show up in the board for 30 days).
9.  **Same Schema/Structure?**  
    Yes. We will use the exact migrations stored in your code to ensure the database "shape" is identical.

---

## II. Plan A — Safest Emergency Plan (Recommended)
*Keep original data untouched. Use a temporary "Bridge" backend for 30 days.*

### 1. Creation & Configuration
*   **New Project:** Create a free project at supabase.com.
*   **Schema:** Run `supabase db push` to apply all existing migrations (`public.profiles`, `public.arrangements`, etc.).
*   **Logic:** Deploy all 30+ Edge Functions to the new project.
*   **App Config:** Update `VITE_SUPABASE_URL` in the Firebase/GitHub environment to point to the temporary project.

### 2. Operational Impact
*   **Accounts:** Teachers/Admins will sign up again. We can manually grant "Primary Administrator" role via the SQL editor to the main user.
*   **Arrangements:** The board will start fresh from today. 
*   **Settings:** We manually set the Academic Year and School name in `public.app_settings` once (takes 30 seconds).
*   **Edge Functions:** Will work exactly as they do now, but using the new project's resources.

### 3. Recovery (Next Month)
1.  Lovable Cloud resumes.
2.  We export the "Emergency Month" arrangements from the temp project.
3.  We import those arrangements into Lovable Cloud.
4.  Switch the URL back. **Total Downtime: 0.**

---

## III. Plan B — Permanent Migration
*Move away from Lovable Cloud permanently to avoid future credit pauses.*

### 1. Strategy
*   Similar to Plan A, but we do not switch back.
*   We link the school's GitHub repository to the new Supabase project's CLI for deployments.
*   **Advantage:** The school owns the database directly. A "credit pause" on the Lovable workspace will **never** stop the school app again.

### 2. Execution
*   We finalize the new project setup.
*   Once Lovable Cloud resumes next month, we do a **Final Sync** (Move all historical arrangements and old user accounts) to the new project.
*   Decommission the Lovable Cloud instance.

---

## IV. Recommendation for Arrengo
I recommend **Plan A** for the next 30 days. It involves **zero risk** to your existing data.

### Next Steps (Requires User Action):
1.  **Create a Supabase account** (free) at [supabase.com](https://supabase.com).
2.  **Create a new project** named "Arrango-Emergency".
3.  **Provide me the Project Ref** (the string in the URL, e.g., `abcdefghij...`).
4.  **I will then prepare the migration bundle** which will contain the commands to make Arrengo live again.

**Do you approve Plan A?** I am standing by to generate the migration scripts.
