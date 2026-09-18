
ALTER TABLE public.arrangements
  ADD COLUMN IF NOT EXISTS scheduled_publish_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_arrangements_scheduled
  ON public.arrangements (status, scheduled_publish_at);

-- Replace public select policy so scheduled rows stay hidden until their time
DROP POLICY IF EXISTS "Anyone can view arrangements" ON public.arrangements;
CREATE POLICY "Public can view published arrangements"
  ON public.arrangements
  FOR SELECT
  USING (
    status IN ('active','archived')
    OR (status = 'scheduled' AND scheduled_publish_at IS NOT NULL AND scheduled_publish_at <= now())
    OR public.is_admin(auth.uid())
  );
