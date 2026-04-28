
CREATE TYPE public.app_role AS ENUM ('super_admin', 'admin');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login TIMESTAMPTZ
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','super_admin'))
$$;

CREATE TABLE public.arrangements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_type TEXT NOT NULL DEFAULT 'application/pdf',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  notes TEXT,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  uploaded_by_name TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  arrangement_date DATE NOT NULL DEFAULT CURRENT_DATE
);
ALTER TABLE public.arrangements ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_arrangements_status ON public.arrangements(status);
CREATE INDEX idx_arrangements_uploaded_at ON public.arrangements(uploaded_at DESC);

CREATE TABLE public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL,
  details TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_activity_logs_created_at ON public.activity_logs(created_at DESC);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE user_count INT;
BEGIN
  INSERT INTO public.profiles (id, name, email) VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.email
  );
  SELECT COUNT(*) INTO user_count FROM auth.users;
  IF user_count = 1 THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin');
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.archive_old_active()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'active' THEN
    UPDATE public.arrangements SET status = 'archived'
      WHERE id <> NEW.id AND status = 'active';
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_archive_old_active
AFTER INSERT OR UPDATE OF status ON public.arrangements
FOR EACH ROW WHEN (NEW.status = 'active')
EXECUTE FUNCTION public.archive_old_active();

CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Admins view all profiles" ON public.profiles FOR SELECT USING (public.is_admin(auth.uid()));
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users view own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Super admin views all roles" ON public.user_roles FOR SELECT USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Super admin inserts roles" ON public.user_roles FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Super admin deletes roles" ON public.user_roles FOR DELETE USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Anyone can view arrangements" ON public.arrangements FOR SELECT USING (true);
CREATE POLICY "Admins insert arrangements" ON public.arrangements FOR INSERT WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins update arrangements" ON public.arrangements FOR UPDATE USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins delete arrangements" ON public.arrangements FOR DELETE USING (public.is_admin(auth.uid()));

CREATE POLICY "Admins view activity" ON public.activity_logs FOR SELECT USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins insert activity" ON public.activity_logs FOR INSERT WITH CHECK (public.is_admin(auth.uid()));

INSERT INTO storage.buckets (id, name, public) VALUES ('arrangements', 'arrangements', true);

CREATE POLICY "Public read arrangements bucket" ON storage.objects FOR SELECT USING (bucket_id = 'arrangements');
CREATE POLICY "Admins upload arrangements" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'arrangements' AND public.is_admin(auth.uid()));
CREATE POLICY "Admins update arrangements files" ON storage.objects FOR UPDATE USING (bucket_id = 'arrangements' AND public.is_admin(auth.uid()));
CREATE POLICY "Admins delete arrangements files" ON storage.objects FOR DELETE USING (bucket_id = 'arrangements' AND public.is_admin(auth.uid()));
