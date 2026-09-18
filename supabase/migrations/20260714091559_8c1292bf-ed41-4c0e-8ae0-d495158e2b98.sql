
CREATE OR REPLACE FUNCTION public.find_profile_for_recovery(_email text)
RETURNS TABLE(id uuid, name text, email text, avatar_url text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.name, p.email, p.avatar_url
  FROM public.profiles p
  WHERE lower(p.email) = lower(trim(_email))
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.find_profile_for_recovery(text) TO anon, authenticated;
