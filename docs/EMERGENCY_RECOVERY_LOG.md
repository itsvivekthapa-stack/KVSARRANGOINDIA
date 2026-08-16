# Emergency Recovery: Plan A (Bridge Strategy)
**Status:** In Progress
**Target Project:** `ccbqkdacuusslwckrkqg`

## 1. Local Environment Preparation
The project is currently configured to use Lovable Cloud (`lwvjumzmbcrtrhpuogwu`). We will prepare the local environment to target the emergency project for deployment operations.

## 2. Database Schema Deployment
We will apply all 46 migrations to the new project.
**Command:** `supabase db push` (after linking)

## 3. Edge Functions Deployment
We will deploy all functions under `supabase/functions/`.
**Command:** `supabase functions deploy`

## 4. Application Re-pointing
We will update `.env` and GitHub Actions secrets.
**Target URL:** `https://ccbqkdacuusslwckrkqg.supabase.co`
**Target Key:** (To be provided by user or fetched if possible)

## 5. Security Note
Auth users from Lovable Cloud cannot be migrated while it is paused.
Admins must sign up on the new project and be manually promoted via SQL.
