-- Re-allow the auto-publish RPC for any visitor so scheduled arrangements
-- promote on time even when no admin is viewing.
GRANT EXECUTE ON FUNCTION public.publish_due_arrangements() TO anon, authenticated;

-- Indexes used by Student + Admin pages
CREATE INDEX IF NOT EXISTS idx_arrangements_status ON public.arrangements (status);
CREATE INDEX IF NOT EXISTS idx_arrangements_uploaded_at_desc ON public.arrangements (uploaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_arrangements_scheduled_publish_at
  ON public.arrangements (scheduled_publish_at)
  WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles (user_id);