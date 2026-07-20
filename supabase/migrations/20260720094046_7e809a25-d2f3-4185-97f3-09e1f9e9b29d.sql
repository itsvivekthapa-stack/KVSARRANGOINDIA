
CREATE OR REPLACE FUNCTION audit.record_breakglass(
  _operator_person_id uuid,
  _target_tenant_id   uuid,
  _reason             text,
  _operation          text,
  _correlation_id     uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _id uuid;
BEGIN
  IF _operator_person_id IS NULL THEN
    RAISE EXCEPTION 'operator_person_id required' USING ERRCODE = '22023';
  END IF;
  IF _reason IS NULL OR length(btrim(_reason)) = 0 THEN
    RAISE EXCEPTION 'reason required' USING ERRCODE = '22023';
  END IF;
  IF _operation IS NULL OR length(btrim(_operation)) = 0 THEN
    RAISE EXCEPTION 'operation required' USING ERRCODE = '22023';
  END IF;
  IF _correlation_id IS NULL THEN
    RAISE EXCEPTION 'correlation_id required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO audit.breakglass_events(
    operator_person_id, target_tenant_id, reason, operation, correlation_id
  ) VALUES (
    _operator_person_id, _target_tenant_id, _reason, _operation, _correlation_id
  ) RETURNING id INTO _id;

  RETURN _id;
END $$;

REVOKE ALL ON FUNCTION audit.record_breakglass(uuid,uuid,text,text,uuid) FROM public;
GRANT EXECUTE ON FUNCTION audit.record_breakglass(uuid,uuid,text,text,uuid) TO service_role;

INSERT INTO platform.role_capabilities(role_key, capability_key) VALUES
  ('platform_operator', 'platform.breakglass')
ON CONFLICT DO NOTHING;
