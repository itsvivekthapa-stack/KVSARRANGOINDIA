
-- 1) weekly_sub_count: per-teacher weekly ledger for the 36-cap
CREATE TABLE IF NOT EXISTS public.weekly_sub_count (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  week_start DATE NOT NULL,
  sub_periods_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, week_start)
);
CREATE INDEX IF NOT EXISTS idx_weekly_sub_count_week ON public.weekly_sub_count(week_start);

GRANT SELECT ON public.weekly_sub_count TO authenticated;
GRANT SELECT ON public.weekly_sub_count TO anon;
GRANT ALL ON public.weekly_sub_count TO service_role;

ALTER TABLE public.weekly_sub_count ENABLE ROW LEVEL SECURITY;

CREATE POLICY "weekly_sub_count read all"
  ON public.weekly_sub_count FOR SELECT
  USING (true);

CREATE POLICY "weekly_sub_count admins write"
  ON public.weekly_sub_count FOR ALL
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- 2) teacher_aliases: canonical name mapping for parser
CREATE TABLE IF NOT EXISTS public.teacher_aliases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alias TEXT NOT NULL UNIQUE,
  canonical_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.teacher_aliases TO authenticated;
GRANT SELECT ON public.teacher_aliases TO anon;
GRANT ALL ON public.teacher_aliases TO service_role;

ALTER TABLE public.teacher_aliases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "teacher_aliases read all"
  ON public.teacher_aliases FOR SELECT USING (true);

CREATE POLICY "teacher_aliases admin write"
  ON public.teacher_aliases FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Seed known aliases
INSERT INTO public.teacher_aliases (alias, canonical_name) VALUES
  ('SHAHEEN NABEEL', 'SHAHEEN'),
  ('SAHEEN', 'SHAHEEN'),
  ('R.C. YADAV', 'RADHA CHARAN'),
  ('R C YADAV', 'RADHA CHARAN'),
  ('RADHACHARAN', 'RADHA CHARAN'),
  ('ARTI SHARMA', 'ARTI'),
  ('AARTI', 'ARTI')
ON CONFLICT (alias) DO NOTHING;

-- 3) Extend arrangement_runs with per-cell JSON breakdown
ALTER TABLE public.arrangement_runs
  ADD COLUMN IF NOT EXISTS cells JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 4) RPC: bump weekly count (idempotent per date via ledger check)
CREATE TABLE IF NOT EXISTS public.weekly_sub_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id TEXT NOT NULL,
  arrangement_date DATE NOT NULL,
  period INTEGER NOT NULL,
  UNIQUE (teacher_id, arrangement_date, period)
);
GRANT SELECT, INSERT, DELETE ON public.weekly_sub_ledger TO authenticated;
GRANT ALL ON public.weekly_sub_ledger TO service_role;
ALTER TABLE public.weekly_sub_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ledger read all" ON public.weekly_sub_ledger FOR SELECT USING (true);
CREATE POLICY "ledger admin write" ON public.weekly_sub_ledger FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.apply_weekly_sub_counts(
  _date DATE,
  _entries JSONB  -- [{teacher_id, teacher_name, period}]
) RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  wk_start DATE;
  entry JSONB;
  tid TEXT;
  tname TEXT;
  per INTEGER;
  inserted INTEGER := 0;
BEGIN
  wk_start := _date - ((EXTRACT(DOW FROM _date)::INT + 6) % 7);

  -- Clear existing ledger for this date (allows re-publish)
  DELETE FROM public.weekly_sub_ledger WHERE arrangement_date = _date;

  -- Recompute weekly_sub_count for affected teachers this week
  FOR entry IN SELECT * FROM jsonb_array_elements(_entries) LOOP
    tid := entry->>'teacher_id';
    tname := entry->>'teacher_name';
    per := (entry->>'period')::INT;
    INSERT INTO public.weekly_sub_ledger(teacher_id, arrangement_date, period)
      VALUES (tid, _date, per)
      ON CONFLICT DO NOTHING;
    inserted := inserted + 1;
  END LOOP;

  -- Rebuild counts for this week from the ledger (source of truth)
  DELETE FROM public.weekly_sub_count WHERE week_start = wk_start;
  INSERT INTO public.weekly_sub_count (teacher_id, teacher_name, week_start, sub_periods_count)
  SELECT l.teacher_id,
         COALESCE((SELECT teacher_name FROM jsonb_to_recordset(_entries) AS x(teacher_id TEXT, teacher_name TEXT)
                   WHERE x.teacher_id = l.teacher_id LIMIT 1), l.teacher_id),
         wk_start,
         COUNT(*)
  FROM public.weekly_sub_ledger l
  WHERE l.arrangement_date BETWEEN wk_start AND wk_start + 5
  GROUP BY l.teacher_id;

  RETURN inserted;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.apply_weekly_sub_counts(DATE, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_weekly_sub_counts(DATE, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_weekly_sub_counts(DATE, JSONB) TO service_role;
