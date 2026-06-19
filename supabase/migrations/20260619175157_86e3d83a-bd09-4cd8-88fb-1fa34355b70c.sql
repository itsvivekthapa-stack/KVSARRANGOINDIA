
CREATE TABLE public.arrangement_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  arrangement_date date NOT NULL UNIQUE,
  day text NOT NULL,
  period_count integer NOT NULL DEFAULT 8,
  assignments jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  generated_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.arrangement_runs TO authenticated;
GRANT ALL ON public.arrangement_runs TO service_role;

ALTER TABLE public.arrangement_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read arrangement runs"
  ON public.arrangement_runs FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY "Admins can insert arrangement runs"
  ON public.arrangement_runs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins can update arrangement runs"
  ON public.arrangement_runs FOR UPDATE
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins can delete arrangement runs"
  ON public.arrangement_runs FOR DELETE
  TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE TRIGGER set_updated_at_arrangement_runs
  BEFORE UPDATE ON public.arrangement_runs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_arrangement_runs_date ON public.arrangement_runs (arrangement_date);
