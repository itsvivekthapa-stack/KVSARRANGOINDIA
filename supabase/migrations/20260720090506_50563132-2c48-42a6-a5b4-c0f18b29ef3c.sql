
INSERT INTO platform.role_capabilities(role_key, capability_key) VALUES
  ('platform_operator','platform.jobs.run'),
  ('platform_operator','platform.jobs.read')
ON CONFLICT DO NOTHING;

-- Job 1
CREATE OR REPLACE FUNCTION ops.job_publish_due_arrangements()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ops, public AS $$
DECLARE
  v_lock boolean; v_run record; v_out jsonb := '[]'::jsonb; v_r jsonb; v_err text;
  v_processed int := 0; v_correlation uuid := gen_random_uuid();
BEGIN
  SELECT pg_try_advisory_lock(hashtext('m8-publish-due-arrangements')) INTO v_lock;
  IF NOT v_lock THEN RETURN jsonb_build_object('status','skipped_concurrent'); END IF;
  FOR v_run IN
    SELECT DISTINCT ar.run_id, r.input_hash
    FROM ops.arrangements ar
    JOIN ops.arrangement_runs r ON r.id = ar.run_id
    WHERE ar.status = 'scheduled'
      AND ar.scheduled_publish_at IS NOT NULL
      AND ar.scheduled_publish_at <= now()
    LIMIT 200
  LOOP
    BEGIN
      SELECT ops.publish_arrangement_run(v_run.run_id, 6, v_run.input_hash, NULL) INTO v_r;
      v_processed := v_processed + 1;
      v_out := v_out || jsonb_build_array(jsonb_build_object('run_id', v_run.run_id, 'ok', true, 'result', v_r));
    EXCEPTION WHEN OTHERS THEN
      v_err := SQLERRM;
      v_out := v_out || jsonb_build_array(jsonb_build_object('run_id', v_run.run_id, 'ok', false, 'error', v_err));
    END;
  END LOOP;
  PERFORM pg_advisory_unlock(hashtext('m8-publish-due-arrangements'));
  RETURN jsonb_build_object('status','ok','processed',v_processed,'correlation_id',v_correlation,'results',v_out);
END $$;
REVOKE ALL ON FUNCTION ops.job_publish_due_arrangements() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.job_publish_due_arrangements() TO service_role;

-- Job 2
CREATE OR REPLACE FUNCTION ingestion.job_sweep_stale_batches()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ingestion, public AS $$
DECLARE v_lock boolean; v_n int;
BEGIN
  SELECT pg_try_advisory_lock(hashtext('m8-ingestion-sweep-stale')) INTO v_lock;
  IF NOT v_lock THEN RETURN jsonb_build_object('status','skipped_concurrent'); END IF;
  WITH upd AS (
    UPDATE ingestion.batches
       SET state='rejected', outcome='stale_timeout', updated_at = now()
     WHERE state='pending'
       AND submitted_at IS NOT NULL
       AND submitted_at < (now() - interval '1 hour')
    RETURNING 1
  )
  SELECT count(*) INTO v_n FROM upd;
  PERFORM pg_advisory_unlock(hashtext('m8-ingestion-sweep-stale'));
  RETURN jsonb_build_object('status','ok','cancelled_count',v_n);
END $$;
REVOKE ALL ON FUNCTION ingestion.job_sweep_stale_batches() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ingestion.job_sweep_stale_batches() TO service_role;

-- Job 3
CREATE OR REPLACE FUNCTION academic.job_recheck_session_health()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = academic, public AS $$
DECLARE v_lock boolean; v_sess record; v_checked int := 0; v_failed int := 0; v_res jsonb;
BEGIN
  SELECT pg_try_advisory_lock(hashtext('m8-session-health-recheck')) INTO v_lock;
  IF NOT v_lock THEN RETURN jsonb_build_object('status','skipped_concurrent'); END IF;
  FOR v_sess IN SELECT id FROM academic.sessions WHERE state IN ('active','closing') LOOP
    BEGIN
      v_res := academic.validate_session_health(v_sess.id);
      IF (v_res->>'ok')::boolean IS DISTINCT FROM TRUE THEN v_failed := v_failed + 1; END IF;
      v_checked := v_checked + 1;
    EXCEPTION WHEN OTHERS THEN v_failed := v_failed + 1;
    END;
  END LOOP;
  PERFORM pg_advisory_unlock(hashtext('m8-session-health-recheck'));
  RETURN jsonb_build_object('status','ok','checked',v_checked,'failed',v_failed);
END $$;
REVOKE ALL ON FUNCTION academic.job_recheck_session_health() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic.job_recheck_session_health() TO service_role;

-- Job 4
CREATE OR REPLACE FUNCTION ops.job_ledger_integrity_scan()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ops, public AS $$
DECLARE v_lock boolean; v_orphans int; v_over jsonb;
BEGIN
  SELECT pg_try_advisory_lock(hashtext('m8-ledger-integrity-scan')) INTO v_lock;
  IF NOT v_lock THEN RETURN jsonb_build_object('status','skipped_concurrent'); END IF;
  SELECT COUNT(*) INTO v_orphans
  FROM ops.weekly_sub_ledger l
  LEFT JOIN ops.arrangements a ON a.id = l.arrangement_id
  WHERE a.id IS NULL;
  WITH counts AS (
    SELECT l.tenant_id, l.session_id, l.teacher_person_id, l.week_start, COUNT(*) AS n
    FROM ops.weekly_sub_ledger l
    JOIN ops.arrangements a ON a.id = l.arrangement_id
    WHERE a.status = 'published'
    GROUP BY 1,2,3,4
  )
  SELECT jsonb_agg(jsonb_build_object(
    'tenant_id',tenant_id,'session_id',session_id,
    'teacher_person_id',teacher_person_id,'week_start',week_start,'count',n
  )) INTO v_over
  FROM counts WHERE n > 6;
  PERFORM pg_advisory_unlock(hashtext('m8-ledger-integrity-scan'));
  RETURN jsonb_build_object('status','ok','orphans',v_orphans,'over_cap_rows',COALESCE(v_over,'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION ops.job_ledger_integrity_scan() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.job_ledger_integrity_scan() TO service_role;

-- Job 5
CREATE OR REPLACE FUNCTION audit.job_ensure_next_partition()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = audit, public AS $$
DECLARE v_lock boolean; v_created text[] := ARRAY[]::text[]; v_month date; v_next date; v_name text; i int;
BEGIN
  SELECT pg_try_advisory_lock(hashtext('m8-audit-partition-ensure')) INTO v_lock;
  IF NOT v_lock THEN RETURN jsonb_build_object('status','skipped_concurrent'); END IF;
  FOR i IN 1..3 LOOP
    v_month := date_trunc('month', now() + (i || ' month')::interval)::date;
    v_next  := (v_month + interval '1 month')::date;
    v_name  := 'events_' || to_char(v_month,'YYYYMM');
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='audit' AND c.relname=v_name
    ) THEN
      EXECUTE format(
        'CREATE TABLE audit.%I PARTITION OF audit.events FOR VALUES FROM (%L) TO (%L)',
        v_name, v_month, v_next
      );
      v_created := array_append(v_created, v_name);
    END IF;
  END LOOP;
  PERFORM pg_advisory_unlock(hashtext('m8-audit-partition-ensure'));
  RETURN jsonb_build_object('status','ok','created',to_jsonb(v_created));
END $$;
REVOKE ALL ON FUNCTION audit.job_ensure_next_partition() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION audit.job_ensure_next_partition() TO service_role;

-- Read view (operator-only enforced at API by capability)
CREATE OR REPLACE VIEW api_read.v_job_runs
  WITH (security_invoker = true) AS
SELECT d.jobid, j.jobname AS job_key, d.start_time, d.end_time, d.status, d.return_message
FROM cron.job_run_details d
JOIN cron.job j ON j.jobid = d.jobid
ORDER BY d.start_time DESC;

GRANT SELECT ON api_read.v_job_runs TO authenticated, service_role;
