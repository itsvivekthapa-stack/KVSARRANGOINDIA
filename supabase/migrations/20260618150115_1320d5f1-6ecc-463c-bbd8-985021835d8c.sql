
-- Timetable versions: each uploaded master timetable
CREATE TABLE public.timetable_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  period_count int NOT NULL CHECK (period_count BETWEEN 1 AND 12),
  days text[] NOT NULL,
  raw_sheets jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT false,
  uploaded_by uuid,
  uploaded_by_name text,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  notes text
);

GRANT SELECT ON public.timetable_versions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_versions TO authenticated;
GRANT ALL ON public.timetable_versions TO service_role;

ALTER TABLE public.timetable_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view timetable versions"
  ON public.timetable_versions FOR SELECT
  USING (true);

CREATE POLICY "Admins insert timetable versions"
  ON public.timetable_versions FOR INSERT
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins update timetable versions"
  ON public.timetable_versions FOR UPDATE
  USING (public.is_admin(auth.uid()));

CREATE POLICY "Super admins delete timetable versions"
  ON public.timetable_versions FOR DELETE
  USING (public.has_role(auth.uid(), 'super_admin'));

-- Only one row may be active at a time
CREATE UNIQUE INDEX timetable_versions_one_active
  ON public.timetable_versions (is_active)
  WHERE is_active = true;

-- Teachers belong to a timetable version
CREATE TABLE public.teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.timetable_versions(id) ON DELETE CASCADE,
  honorific text,
  name text NOT NULL,
  designation text,
  schedule jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX teachers_version_id_idx ON public.teachers(version_id);

GRANT SELECT ON public.teachers TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teachers TO authenticated;
GRANT ALL ON public.teachers TO service_role;

ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view teachers"
  ON public.teachers FOR SELECT
  USING (true);

CREATE POLICY "Admins insert teachers"
  ON public.teachers FOR INSERT
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins update teachers"
  ON public.teachers FOR UPDATE
  USING (public.is_admin(auth.uid()));

CREATE POLICY "Admins delete teachers"
  ON public.teachers FOR DELETE
  USING (public.is_admin(auth.uid()));

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER teachers_set_updated_at
BEFORE UPDATE ON public.teachers
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Realtime
ALTER TABLE public.timetable_versions REPLICA IDENTITY FULL;
ALTER TABLE public.teachers REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.timetable_versions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.teachers;
