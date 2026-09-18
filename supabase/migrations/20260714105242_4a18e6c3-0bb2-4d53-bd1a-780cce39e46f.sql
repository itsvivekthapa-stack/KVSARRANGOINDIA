
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS access_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS access_note text,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS access_requested_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS access_reviewed_at timestamptz;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_access_status_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_access_status_check
  CHECK (access_status IN ('pending','rejected','approved'));

-- User self-service: submit or update their access request note, moves state back to pending.
CREATE OR REPLACE FUNCTION public.request_admin_access(_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF public.is_admin(_uid) THEN
    RAISE EXCEPTION 'Already an admin';
  END IF;
  UPDATE public.profiles
     SET access_status = 'pending',
         access_note = NULLIF(trim(_note), ''),
         rejection_reason = NULL,
         access_requested_at = now(),
         access_reviewed_at = NULL
   WHERE id = _uid;
  -- Ensure role row exists as pending_admin
  INSERT INTO public.user_roles(user_id, role) VALUES (_uid, 'pending_admin')
    ON CONFLICT (user_id, role) DO NOTHING;
END; $$;

-- Super-admin action: reject an access request with a reason (does not change role).
CREATE OR REPLACE FUNCTION public.reject_admin_access(_target uuid, _reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only the primary administrator can reject requests';
  END IF;
  UPDATE public.profiles
     SET access_status = 'rejected',
         rejection_reason = NULLIF(trim(_reason), ''),
         access_reviewed_at = now()
   WHERE id = _target;
END; $$;

-- Make handle_new_user set access_status='pending' with the initial note if provided via metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE user_count INT;
BEGIN
  INSERT INTO public.profiles (id, name, email, access_note, access_status, access_requested_at)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.email,
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'access_note','')), ''),
    'pending',
    now()
  );
  SELECT COUNT(*) INTO user_count FROM auth.users;
  IF user_count = 1 THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin');
    UPDATE public.profiles SET access_status='approved' WHERE id = NEW.id;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'pending_admin');
  END IF;
  RETURN NEW;
END; $$;

-- When super admin promotes a role, mark approved
CREATE OR REPLACE FUNCTION public.set_user_role(_target uuid, _new_role app_role)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only the primary administrator can change roles';
  END IF;
  DELETE FROM public.user_roles WHERE user_id = _target;
  INSERT INTO public.user_roles(user_id, role) VALUES (_target, _new_role);
  IF _new_role IN ('admin','super_admin') THEN
    UPDATE public.profiles
       SET access_status = 'approved',
           rejection_reason = NULL,
           access_reviewed_at = now()
     WHERE id = _target;
  END IF;
END; $$;
