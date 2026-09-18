
-- Hide future scheduled arrangements from the public; admins see all.
DROP POLICY IF EXISTS "Public can view arrangements" ON public.arrangements;
CREATE POLICY "Public can view arrangements"
  ON public.arrangements
  FOR SELECT
  USING (
    status IN ('active','archived')
    OR (status = 'scheduled' AND scheduled_publish_at IS NOT NULL AND scheduled_publish_at <= now())
    OR public.is_admin(auth.uid())
  );

-- Function to promote due scheduled arrangements to active and archive previous actives.
CREATE OR REPLACE FUNCTION public.publish_due_arrangements()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  due_count integer := 0;
BEGIN
  SELECT count(*) INTO due_count
  FROM public.arrangements
  WHERE status = 'scheduled'
    AND scheduled_publish_at IS NOT NULL
    AND scheduled_publish_at <= now();

  IF due_count = 0 THEN
    RETURN 0;
  END IF;

  -- Archive currently active rows (they will be replaced)
  UPDATE public.arrangements
     SET status = 'archived'
   WHERE status = 'active';

  -- Promote all due scheduled to active
  UPDATE public.arrangements
     SET status = 'active'
   WHERE status = 'scheduled'
     AND scheduled_publish_at IS NOT NULL
     AND scheduled_publish_at <= now();

  RETURN due_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.publish_due_arrangements() TO anon, authenticated, service_role;
