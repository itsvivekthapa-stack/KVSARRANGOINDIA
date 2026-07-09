
CREATE OR REPLACE FUNCTION public.reset_weekly_sub_counts(_teacher_id text, _week_start date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  removed integer := 0;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only admins can reset weekly counts';
  END IF;

  IF _teacher_id IS NULL OR _teacher_id = '' THEN
    DELETE FROM public.weekly_sub_ledger
      WHERE arrangement_date BETWEEN _week_start AND _week_start + 5;
    GET DIAGNOSTICS removed = ROW_COUNT;
    DELETE FROM public.weekly_sub_count WHERE week_start = _week_start;
  ELSE
    DELETE FROM public.weekly_sub_ledger
      WHERE teacher_id = _teacher_id
        AND arrangement_date BETWEEN _week_start AND _week_start + 5;
    GET DIAGNOSTICS removed = ROW_COUNT;
    DELETE FROM public.weekly_sub_count
      WHERE week_start = _week_start AND teacher_id = _teacher_id;
  END IF;

  -- Rebuild weekly_sub_count from ledger for this week
  INSERT INTO public.weekly_sub_count (teacher_id, teacher_name, week_start, sub_periods_count)
  SELECT l.teacher_id, l.teacher_id, _week_start, COUNT(*)
    FROM public.weekly_sub_ledger l
   WHERE l.arrangement_date BETWEEN _week_start AND _week_start + 5
     AND (_teacher_id IS NULL OR _teacher_id = '' OR l.teacher_id = _teacher_id)
   GROUP BY l.teacher_id
  ON CONFLICT (teacher_id, week_start) DO UPDATE
    SET sub_periods_count = EXCLUDED.sub_periods_count;

  RETURN removed;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reset_weekly_sub_counts(text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_weekly_sub_counts(text, date) TO authenticated, service_role;
