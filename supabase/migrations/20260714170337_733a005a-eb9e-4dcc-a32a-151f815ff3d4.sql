
-- app_settings key/value table
CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

GRANT SELECT ON public.app_settings TO authenticated, anon;
GRANT INSERT, UPDATE, DELETE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "app_settings readable by everyone"
  ON public.app_settings FOR SELECT
  USING (true);

CREATE POLICY "Only primary admin can insert app_settings"
  ON public.app_settings FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Only primary admin can update app_settings"
  ON public.app_settings FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Only primary admin can delete app_settings"
  ON public.app_settings FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE TRIGGER app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Storage policies for the tutorials bucket
CREATE POLICY "Admins can read tutorials"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tutorials' AND public.is_admin(auth.uid()));

CREATE POLICY "Primary admin can upload tutorials"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tutorials' AND public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Primary admin can update tutorials"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'tutorials' AND public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Primary admin can delete tutorials"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'tutorials' AND public.has_role(auth.uid(), 'super_admin'));
