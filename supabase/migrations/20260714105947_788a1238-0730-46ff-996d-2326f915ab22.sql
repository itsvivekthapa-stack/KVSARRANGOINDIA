CREATE OR REPLACE FUNCTION public.request_admin_access(_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _last_requested_at timestamptz;
  _seconds_remaining integer;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF public.is_admin(_uid) THEN
    RAISE EXCEPTION 'Already an admin';
  END IF;

  SELECT access_requested_at
    INTO _last_requested_at
    FROM public.profiles
   WHERE id = _uid
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF _last_requested_at IS NOT NULL
     AND now() < _last_requested_at + interval '2 minutes' THEN
    _seconds_remaining := GREATEST(
      1,
      CEIL(EXTRACT(EPOCH FROM ((_last_requested_at + interval '2 minutes') - now())))::integer
    );
    RAISE EXCEPTION 'Please wait % seconds before sending another request', _seconds_remaining;
  END IF;

  UPDATE public.profiles
     SET access_status = 'pending',
         access_note = NULLIF(trim(_note), ''),
         rejection_reason = NULL,
         access_requested_at = now(),
         access_reviewed_at = NULL
   WHERE id = _uid;

  INSERT INTO public.user_roles(user_id, role)
  VALUES (_uid, 'pending_admin')
  ON CONFLICT (user_id, role) DO NOTHING;
END;
$function$;

REVOKE ALL ON FUNCTION public.request_admin_access(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_admin_access(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_admin_access(text) TO service_role;