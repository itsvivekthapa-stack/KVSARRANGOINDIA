
-- Capabilities
INSERT INTO platform.role_capabilities(role_key, capability_key) VALUES
  ('tenant_admin',     'arrangement.publish'),
  ('platform_operator','arrangement.publish'),
  ('tenant_admin',     'arrangement.schedule'),
  ('platform_operator','arrangement.schedule')
ON CONFLICT DO NOTHING;

-- Ledger idempotency
CREATE UNIQUE INDEX IF NOT EXISTS ux_weekly_sub_ledger_dedupe
  ON ops.weekly_sub_ledger(arrangement_id, teacher_person_id, period);

-- Helper: ISO Monday for a date
CREATE OR REPLACE FUNCTION ops.iso_week_start(d date)
RETURNS date LANGUAGE sql IMMUTABLE AS $$
  SELECT (d - ((EXTRACT(ISODOW FROM d)::int - 1)))::date
$$;

-- Publish RPC
CREATE OR REPLACE FUNCTION ops.publish_arrangement_run(
  p_run_id           uuid,
  p_weekly_cap       int,
  p_current_input_hash text,
  p_actor            uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ops, public AS $$
DECLARE
  v_run           ops.arrangement_runs%ROWTYPE;
  v_session       academic.sessions%ROWTYPE;
  v_arr_ids       uuid[] := ARRAY[]::uuid[];
  v_super_ids     uuid[] := ARRAY[]::uuid[];
  v_ledger_rows   int := 0;
  v_violations    jsonb;
BEGIN
  SELECT * INTO v_run FROM ops.arrangement_runs WHERE id = p_run_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ARRANGEMENT_RUN_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  -- Snapshot freshness guard (ADR-007)
  IF v_run.input_hash IS NOT NULL AND p_current_input_hash IS NOT NULL
     AND v_run.input_hash <> p_current_input_hash THEN
    RAISE EXCEPTION 'ARRANGEMENT_STALE_INPUT' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_session FROM academic.sessions WHERE id = v_run.session_id;
  IF v_session.state NOT IN ('active','closing') THEN
    RAISE EXCEPTION 'ARRANGEMENT_SESSION_NOT_MUTABLE' USING ERRCODE = 'P0001';
  END IF;

  -- Collect draft arrangements for this run
  SELECT array_agg(id) INTO v_arr_ids
  FROM ops.arrangements
  WHERE run_id = p_run_id AND status IN ('draft','scheduled');

  IF v_arr_ids IS NULL OR array_length(v_arr_ids,1) IS NULL THEN
    RAISE EXCEPTION 'ARRANGEMENT_RUN_NOT_PUBLISHABLE' USING ERRCODE = 'P0001';
  END IF;

  -- Cap check: proposed increments per teacher/week from run assignments
  WITH proposed AS (
    SELECT
      (a->>'teacher_person_id')::uuid AS teacher_person_id,
      (a->>'period')::int              AS period,
      ops.iso_week_start(v_run.arrangement_date) AS week_start
    FROM jsonb_array_elements(COALESCE(v_run.assignments,'[]'::jsonb)) a
    WHERE (a->>'teacher_person_id') IS NOT NULL
  ),
  existing AS (
    SELECT l.teacher_person_id, COUNT(*) AS n
    FROM ops.weekly_sub_ledger l
    JOIN ops.arrangements ar ON ar.id = l.arrangement_id
    WHERE l.session_id = v_run.session_id
      AND l.week_start = ops.iso_week_start(v_run.arrangement_date)
      AND ar.status = 'published'
      AND NOT (ar.id = ANY(v_arr_ids))
    GROUP BY 1
  ),
  proposed_agg AS (
    SELECT teacher_person_id, COUNT(*) AS n FROM proposed GROUP BY 1
  ),
  totals AS (
    SELECT COALESCE(p.teacher_person_id, e.teacher_person_id) AS teacher_person_id,
           COALESCE(p.n,0) + COALESCE(e.n,0) AS total
    FROM proposed_agg p FULL OUTER JOIN existing e USING (teacher_person_id)
  )
  SELECT jsonb_agg(jsonb_build_object('teacher_person_id', teacher_person_id, 'total', total))
    INTO v_violations
  FROM totals WHERE total > p_weekly_cap;

  IF v_violations IS NOT NULL THEN
    RAISE EXCEPTION 'ARRANGEMENT_CAP_EXCEEDED: %', v_violations::text USING ERRCODE = 'P0001';
  END IF;

  -- Supersede prior published arrangements for same (session, orgunit, date)
  UPDATE ops.arrangements
     SET status='superseded', superseded_at=now(),
         superseded_by = v_arr_ids[1]
   WHERE session_id = v_run.session_id
     AND orgunit_id = v_run.orgunit_id
     AND arrangement_date = v_run.arrangement_date
     AND status='published'
     AND NOT (id = ANY(v_arr_ids))
  RETURNING id INTO v_super_ids;

  -- Publish the draft rows
  UPDATE ops.arrangements
     SET status='published', published_at=now(), last_edited_by = p_actor
   WHERE id = ANY(v_arr_ids);

  -- Ledger inserts (idempotent via unique index)
  WITH proposed AS (
    SELECT
      (a->>'teacher_person_id')::uuid AS teacher_person_id,
      (a->>'period')::int              AS period
    FROM jsonb_array_elements(COALESCE(v_run.assignments,'[]'::jsonb)) a
    WHERE (a->>'teacher_person_id') IS NOT NULL
  ),
  ins AS (
    INSERT INTO ops.weekly_sub_ledger(
      tenant_id, orgunit_id, session_id, teacher_person_id,
      arrangement_id, arrangement_date, week_start, period
    )
    SELECT v_run.tenant_id, v_run.orgunit_id, v_run.session_id, p.teacher_person_id,
           v_arr_ids[1], v_run.arrangement_date,
           ops.iso_week_start(v_run.arrangement_date), p.period
    FROM proposed p
    ON CONFLICT (arrangement_id, teacher_person_id, period) DO NOTHING
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_ledger_rows FROM ins;

  RETURN jsonb_build_object(
    'arrangement_ids', to_jsonb(v_arr_ids),
    'superseded_ids',  to_jsonb(v_super_ids),
    'ledger_rows_inserted', v_ledger_rows
  );
END $$;

REVOKE ALL ON FUNCTION ops.publish_arrangement_run(uuid,int,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.publish_arrangement_run(uuid,int,text,uuid) TO service_role;

-- Schedule / unschedule
CREATE OR REPLACE FUNCTION ops.schedule_arrangement_run(
  p_run_id uuid, p_publish_at timestamptz, p_actor uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ops, public AS $$
DECLARE v_ids uuid[];
BEGIN
  IF p_publish_at <= now() THEN
    RAISE EXCEPTION 'ARRANGEMENT_SCHEDULE_IN_PAST' USING ERRCODE = 'P0001';
  END IF;
  UPDATE ops.arrangements
     SET status='scheduled', scheduled_publish_at = p_publish_at, last_edited_by = p_actor
   WHERE run_id = p_run_id AND status IN ('draft','scheduled')
  RETURNING id INTO v_ids;
  IF v_ids IS NULL THEN
    RAISE EXCEPTION 'ARRANGEMENT_NOT_SCHEDULABLE' USING ERRCODE='P0001';
  END IF;
  RETURN jsonb_build_object('arrangement_ids', to_jsonb(v_ids), 'publish_at', p_publish_at);
END $$;

REVOKE ALL ON FUNCTION ops.schedule_arrangement_run(uuid,timestamptz,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.schedule_arrangement_run(uuid,timestamptz,uuid) TO service_role;

CREATE OR REPLACE FUNCTION ops.unschedule_arrangement_run(
  p_run_id uuid, p_actor uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ops, public AS $$
DECLARE v_ids uuid[];
BEGIN
  UPDATE ops.arrangements
     SET status='draft', scheduled_publish_at = NULL, last_edited_by = p_actor
   WHERE run_id = p_run_id AND status='scheduled'
  RETURNING id INTO v_ids;
  RETURN jsonb_build_object('arrangement_ids', COALESCE(to_jsonb(v_ids),'[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION ops.unschedule_arrangement_run(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.unschedule_arrangement_run(uuid,uuid) TO service_role;

-- Cap preview (read-only)
CREATE OR REPLACE FUNCTION ops.preview_arrangement_cap(
  p_run_id uuid, p_weekly_cap int
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ops, public AS $$
DECLARE v_run ops.arrangement_runs%ROWTYPE; v_out jsonb;
BEGIN
  SELECT * INTO v_run FROM ops.arrangement_runs WHERE id = p_run_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ARRANGEMENT_RUN_NOT_FOUND' USING ERRCODE='P0002';
  END IF;
  WITH proposed AS (
    SELECT (a->>'teacher_person_id')::uuid AS tp, COUNT(*)::int AS n
    FROM jsonb_array_elements(COALESCE(v_run.assignments,'[]'::jsonb)) a
    WHERE (a->>'teacher_person_id') IS NOT NULL
    GROUP BY 1
  ),
  existing AS (
    SELECT l.teacher_person_id AS tp, COUNT(*)::int AS n
    FROM ops.weekly_sub_ledger l
    JOIN ops.arrangements ar ON ar.id = l.arrangement_id
    WHERE l.session_id = v_run.session_id
      AND l.week_start = ops.iso_week_start(v_run.arrangement_date)
      AND ar.status = 'published'
    GROUP BY 1
  )
  SELECT jsonb_agg(jsonb_build_object(
    'teacher_person_id', COALESCE(p.tp,e.tp),
    'proposed', COALESCE(p.n,0),
    'existing', COALESCE(e.n,0),
    'total',    COALESCE(p.n,0)+COALESCE(e.n,0),
    'over_cap', (COALESCE(p.n,0)+COALESCE(e.n,0)) > p_weekly_cap
  ))
  INTO v_out
  FROM proposed p FULL OUTER JOIN existing e USING (tp);
  RETURN jsonb_build_object('cap', p_weekly_cap, 'rows', COALESCE(v_out,'[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION ops.preview_arrangement_cap(uuid,int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.preview_arrangement_cap(uuid,int) TO service_role;

-- Read view: weekly counts
CREATE OR REPLACE VIEW api_read.v_weekly_sub_count
  WITH (security_invoker = true) AS
SELECT l.tenant_id, l.session_id, l.teacher_person_id, l.week_start,
       COUNT(*) FILTER (WHERE ar.status <> 'superseded') AS count_live,
       COUNT(*)                                          AS count_total
FROM ops.weekly_sub_ledger l
JOIN ops.arrangements ar ON ar.id = l.arrangement_id
GROUP BY 1,2,3,4;

GRANT SELECT ON api_read.v_weekly_sub_count TO authenticated, service_role;
