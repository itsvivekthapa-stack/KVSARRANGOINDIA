
DROP POLICY IF EXISTS "Public can view published arrangements" ON public.arrangements;
CREATE POLICY "Public can view arrangements"
  ON public.arrangements
  FOR SELECT
  USING (
    status IN ('active','archived','scheduled')
    OR public.is_admin(auth.uid())
  );
