DO NOT START the Premium PWA Upgrade or Batch A.

This is NOT a feature-development request.

We are currently handling an emergency backend outage because Lovable Cloud has paused due to credit exhaustion.

Our ONLY objective right now is:

KEEP THE EXISTING ARRENGO APPLICATION OPERATIONAL FOR APPROXIMATELY ONE MONTH WITHOUT LOVABLE CLOUD.

Do NOT implement any of the 24 proposed features.

Do NOT:

- change the UI
- redesign anything
- add animations
- add PWA features
- add realtime co-editing
- add i18n
- add command palette
- add OG images
- add background sync
- modify the arrangement engine unnecessarily
- modify existing authentication unnecessarily
- modify existing RLS unnecessarily
- add new features
- refactor unrelated code

The existing application and user experience must remain exactly as they are.

We already completed the Emergency Backend Audit and Emergency Data Strategy.

The agreed emergency strategy is:

OLD LOVABLE CLOUD:

- Keep completely untouched.
- Do not delete or modify existing school data.
- Existing data must remain preserved for recovery later.

TEMPORARY BACKEND:

- Create/use a new FREE Supabase project controlled by us.
- Recreate the exact database schema required by Arrengo.
- Deploy the required existing Edge Functions/Arrangement Engine to the temporary Supabase project.
- Configure authentication for the temporary backend.
- Configure required storage.
- Point the existing Arrengo frontend to the temporary backend.
- Keep Firebase hosting/deployment unchanged unless a technical change is absolutely necessary.

The goal is NOT to build a new Arrengo.

The goal is to make the CURRENT Arrengo work again using the temporary Supabase backend.

Before making any code changes:

1. Confirm the new Supabase Project Ref we provided.
2. Confirm exactly what database schema will be created.
3. Confirm which Edge Functions will be deployed.
4. Confirm what authentication configuration is required.
5. Confirm what storage configuration is required.
6. Confirm which environment variables will change.
7. Confirm that the original Lovable Cloud backend and its data will NOT be modified.
8. Confirm that no existing frontend/UI behavior will be changed.
9. Confirm how existing teachers/admins will be handled during this temporary period.
10. Explain any data that cannot be transferred automatically.

IMPORTANT:  
Do not create fake/demo data except where explicitly necessary for testing.

Do not tell us to manually recreate the entire school's data unless there is genuinely no other option.

After the technical configuration is complete, run QA on the EXISTING functionality:

- Login
- Admin login
- Teacher login
- Student screen
- Teacher management
- Admin management
- Arrangement creation
- Arrangement editing
- Arrangement scheduling
- Arrangement publishing
- Existing arrangement engine
- Existing settings
- Existing navigation
- Existing Firebase deployment

Do not change the visual design while doing this.

The success condition is:

"Arrengo behaves the same as before, but its backend is temporarily running from our independent Supabase project instead of Lovable Cloud."

This is an emergency recovery/migration task, NOT a product upgrade.

Do not begin implementation until you have confirmed this scope.