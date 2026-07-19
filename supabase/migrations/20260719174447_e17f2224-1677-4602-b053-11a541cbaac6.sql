
-- Milestone 10 — Session Rollover & Rollback (ADR-014) — retry

CREATE OR REPLACE FUNCTION academic.validate_session_health(_session_id uuid)
RETURNS TABLE(check_name text, passed boolean, detail text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = academic, ops, platform, public
AS $$
DECLARE _sess academic.sessions%ROWTYPE;
BEGIN
  SELECT * INTO _sess FROM academic.sessions WHERE id = _session_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Session % not found', _session_id USING ERRCODE='P0002'; END IF;
  RETURN QUERY SELECT 'session_state_active'::text, _sess.state='active', format('state=%s',_sess.state);
  RETURN QUERY SELECT 'timetable_present'::text,
    EXISTS(SELECT 1 FROM academic.timetables t WHERE t.session_id=_session_id AND t.status='active'),
    'active timetable required';
  RETURN QUERY SELECT 'timetable_slots_present'::text,
    EXISTS(SELECT 1 FROM academic.timetable_slots ts JOIN academic.timetables t ON t.id=ts.timetable_id
           WHERE t.session_id=_session_id AND t.status='active'),
    'active timetable must have slots';
  RETURN QUERY SELECT 'no_open_drafts'::text,
    NOT EXISTS(SELECT 1 FROM ops.arrangement_drafts d WHERE d.session_id=_session_id AND d.status='open'),
    'drafts must be published or discarded';
END;
$$;
COMMENT ON FUNCTION academic.validate_session_health(uuid) IS 'ADR-014 A2: pre-flight health check.';
REVOKE ALL ON FUNCTION academic.validate_session_health(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic.validate_session_health(uuid) TO authenticated, service_role;


CREATE OR REPLACE FUNCTION academic.begin_session_rollover(
  _source_session_id uuid, _new_code text, _starts_on date, _ends_on date
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path = academic, platform, public
AS $$
DECLARE _src academic.sessions%ROWTYPE; _new_id uuid := gen_random_uuid();
        _uid uuid := auth.uid(); _failed int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
  SELECT * INTO _src FROM academic.sessions WHERE id=_source_session_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Source session % not found', _source_session_id USING ERRCODE='P0002'; END IF;
  IF NOT (platform.is_platform_operator(_uid)
       OR platform.has_orgunit_role(_uid,_src.tenant_id,_src.orgunit_id,'orgunit_admin')
       OR platform.has_orgunit_role(_uid,_src.tenant_id,_src.orgunit_id,'tenant_admin')) THEN
    RAISE EXCEPTION 'Only session administrators can begin rollover' USING ERRCODE='42501';
  END IF;
  IF _src.state <> 'active' THEN
    RAISE EXCEPTION 'Rollover requires active source (got %)', _src.state USING ERRCODE='22023';
  END IF;
  SELECT count(*) INTO _failed FROM academic.validate_session_health(_source_session_id) WHERE passed=false;
  IF _failed > 0 THEN
    RAISE EXCEPTION 'Session health check failed — % check(s) not passing', _failed USING ERRCODE='22023';
  END IF;
  UPDATE academic.sessions SET state='closing', closing_started_at=now(),
         health_check_passed_at=now() WHERE id=_source_session_id;
  INSERT INTO academic.sessions(id,tenant_id,orgunit_id,code,state,calendar_kind,
                                starts_on,ends_on,rollover_from_session_id)
  VALUES (_new_id,_src.tenant_id,_src.orgunit_id,_new_code,'draft',_src.calendar_kind,
          _starts_on,_ends_on,_source_session_id);
  RETURN _new_id;
END;
$$;
COMMENT ON FUNCTION academic.begin_session_rollover(uuid,text,date,date) IS
  'ADR-014: begin rollover. Reversible until finalize.';
REVOKE ALL ON FUNCTION academic.begin_session_rollover(uuid,text,date,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic.begin_session_rollover(uuid,text,date,date) TO authenticated, service_role;


CREATE OR REPLACE FUNCTION academic.finalize_session_rollover(_new_session_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = academic, platform, public
AS $$
DECLARE _new academic.sessions%ROWTYPE; _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
  SELECT * INTO _new FROM academic.sessions WHERE id=_new_session_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Session % not found', _new_session_id USING ERRCODE='P0002'; END IF;
  IF NOT (platform.is_platform_operator(_uid)
       OR platform.has_orgunit_role(_uid,_new.tenant_id,_new.orgunit_id,'orgunit_admin')
       OR platform.has_orgunit_role(_uid,_new.tenant_id,_new.orgunit_id,'tenant_admin')) THEN
    RAISE EXCEPTION 'Only session administrators can finalize rollover' USING ERRCODE='42501';
  END IF;
  IF _new.state <> 'draft' OR _new.rollover_from_session_id IS NULL THEN
    RAISE EXCEPTION 'Session % is not a pending rollover draft', _new_session_id USING ERRCODE='22023';
  END IF;
  UPDATE academic.sessions SET state='active', activated_at=now(),
         rollover_finalized_at=now() WHERE id=_new_session_id;
  UPDATE academic.sessions SET state='archived', archived_at=now()
         WHERE id=_new.rollover_from_session_id;
END;
$$;
COMMENT ON FUNCTION academic.finalize_session_rollover(uuid) IS 'ADR-014: finalize — point of no return.';
REVOKE ALL ON FUNCTION academic.finalize_session_rollover(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic.finalize_session_rollover(uuid) TO authenticated, service_role;


CREATE OR REPLACE FUNCTION academic.rollback_session_rollover(_new_session_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = academic, platform, public
AS $$
DECLARE _new academic.sessions%ROWTYPE; _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
  SELECT * INTO _new FROM academic.sessions WHERE id=_new_session_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Session % not found', _new_session_id USING ERRCODE='P0002'; END IF;
  IF NOT (platform.is_platform_operator(_uid)
       OR platform.has_orgunit_role(_uid,_new.tenant_id,_new.orgunit_id,'orgunit_admin')
       OR platform.has_orgunit_role(_uid,_new.tenant_id,_new.orgunit_id,'tenant_admin')) THEN
    RAISE EXCEPTION 'Only session administrators can rollback rollover' USING ERRCODE='42501';
  END IF;
  IF _new.state <> 'draft' OR _new.rollover_from_session_id IS NULL THEN
    RAISE EXCEPTION 'Session % is not a reversible rollover draft', _new_session_id USING ERRCODE='22023';
  END IF;
  IF _new.rollover_finalized_at IS NOT NULL THEN
    RAISE EXCEPTION 'Rollover already finalized — cannot rollback' USING ERRCODE='22023';
  END IF;
  UPDATE academic.sessions SET state='active', closing_started_at=NULL
         WHERE id=_new.rollover_from_session_id;
  DELETE FROM academic.sessions WHERE id=_new_session_id;
END;
$$;
COMMENT ON FUNCTION academic.rollback_session_rollover(uuid) IS
  'ADR-014 A1: rollback rollover while draft not yet finalized.';
REVOKE ALL ON FUNCTION academic.rollback_session_rollover(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic.rollback_session_rollover(uuid) TO authenticated, service_role;


DO $$ BEGIN
  ASSERT (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
          WHERE n.nspname='academic'
            AND p.proname IN ('validate_session_health','begin_session_rollover',
                              'finalize_session_rollover','rollback_session_rollover'))=4,
    'M10: expected 4 rollover functions';
END $$;

INSERT INTO platform.schema_migration_log(name, checksum, sql_text, notes)
VALUES ('m10_session_rollover_v1',
        encode(digest('m10_session_rollover_v1','sha256'),'hex'),
        'M10 rollover functions',
        'ADR-014 rollover + rollback with health gate');
