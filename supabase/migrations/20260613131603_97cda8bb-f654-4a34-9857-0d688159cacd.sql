
-- 1. Hide uploaded_by UUID from anon users (keep uploaded_by_name visible for "Issued by")
REVOKE SELECT ON public.arrangements FROM anon;
GRANT SELECT (id, title, file_url, file_type, status, notes, arrangement_date, scheduled_publish_at, uploaded_at, uploaded_by_name) ON public.arrangements TO anon;

-- 2. Profiles: add explicit INSERT/DELETE policies
CREATE POLICY "Users insert own profile" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users delete own profile" ON public.profiles
  FOR DELETE TO authenticated USING (auth.uid() = id);

-- 3. Fix archive_old_active search_path
CREATE OR REPLACE FUNCTION public.archive_old_active()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'active' THEN
    UPDATE public.arrangements SET status = 'archived'
      WHERE id <> NEW.id AND status = 'active';
  END IF;
  RETURN NEW;
END; $$;

-- 4. Revoke EXECUTE on SECURITY DEFINER functions not meant to be called by clients
REVOKE EXECUTE ON FUNCTION public.publish_due_arrangements() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.archive_old_active() FROM PUBLIC, anon, authenticated;
-- set_user_role is intentionally callable by signed-in users (self-checks for super_admin)
-- has_role / is_admin are RLS helpers and must remain executable

-- 5. Storage: fix arrangements bucket policies
-- Remove broad listing policy (direct public URLs still work for public buckets)
DROP POLICY IF EXISTS "Public read arrangements bucket" ON storage.objects;
-- Tighten upload policy (previously had no WITH CHECK)
DROP POLICY IF EXISTS "Admins upload arrangements" ON storage.objects;
CREATE POLICY "Admins upload arrangements" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'arrangements' AND public.is_admin(auth.uid()));
