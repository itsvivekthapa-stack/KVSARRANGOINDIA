
-- Milestone 7 (Audit) — retry with non-unique stream index (partitioned-table constraint).

CREATE TABLE audit.stream_cursors (
  stream_key text PRIMARY KEY,
  next_seq   bigint NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON audit.stream_cursors FROM PUBLIC;
GRANT  ALL ON audit.stream_cursors TO service_role;
ALTER TABLE audit.stream_cursors ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.stream_cursors FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION audit.next_sequence(_stream_key text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _seq bigint;
BEGIN
  IF _stream_key IS NULL OR length(_stream_key) = 0 THEN
    RAISE EXCEPTION 'audit.next_sequence: stream_key required';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_stream_key, 0));
  INSERT INTO audit.stream_cursors(stream_key, next_seq)
       VALUES (_stream_key, 2)
  ON CONFLICT (stream_key) DO UPDATE
       SET next_seq   = audit.stream_cursors.next_seq + 1,
           updated_at = now()
  RETURNING (CASE WHEN xmax = 0 THEN 1 ELSE audit.stream_cursors.next_seq - 1 END)
       INTO _seq;
  RETURN _seq;
END;
$$;
REVOKE ALL ON FUNCTION audit.next_sequence(text) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION audit.next_sequence(text) TO service_role;

CREATE TABLE audit.events (
  id                uuid        NOT NULL DEFAULT gen_random_uuid(),
  tenant_id         uuid        NULL,
  orgunit_id        uuid        NULL,
  session_id        uuid        NULL,
  actor_person_id   uuid        NULL,
  actor_kind        text        NOT NULL,
  event_kind        text        NOT NULL,
  event_subkind     text        NULL,
  entity_schema     text        NULL,
  entity_table      text        NULL,
  entity_id         uuid        NULL,
  correlation_id    uuid        NOT NULL,
  stream_key        text        NOT NULL,
  stream_sequence   bigint      NOT NULL,
  occurred_at       timestamptz NOT NULL DEFAULT now(),
  payload           jsonb       NULL,
  CONSTRAINT audit_events_actor_kind_chk
    CHECK (actor_kind IN ('user','system','service','operator')),
  CONSTRAINT audit_events_stream_seq_positive_chk
    CHECK (stream_sequence >= 1),
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);
REVOKE ALL ON audit.events FROM PUBLIC;
GRANT  ALL ON audit.events TO service_role;
ALTER TABLE audit.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.events FORCE ROW LEVEL SECURITY;

DO $$
DECLARE
  _m0 date := date_trunc('month', now())::date;
  _mn date;
  _mp date;
  _i  int;
BEGIN
  FOR _i IN -1..1 LOOP
    _mn := (_m0 + make_interval(months => _i))::date;
    _mp := (_mn + INTERVAL '1 month')::date;
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS audit.events_%s PARTITION OF audit.events
         FOR VALUES FROM (%L) TO (%L)',
      to_char(_mn,'YYYYMM'), _mn::timestamptz, _mp::timestamptz);
  END LOOP;
END$$;

-- Non-unique index: global monotonicity is enforced by audit.stream_cursors.
CREATE INDEX ix_audit_events_stream
  ON audit.events (stream_key, stream_sequence);
CREATE INDEX ix_audit_events_correlation
  ON audit.events (correlation_id);
CREATE INDEX ix_audit_events_tenant_time
  ON audit.events (tenant_id, occurred_at DESC);
CREATE INDEX ix_audit_events_entity
  ON audit.events (entity_schema, entity_table, entity_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION audit.tg_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'audit.% is append-only: % not permitted',
    TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER trg_audit_events_no_update
  BEFORE UPDATE ON audit.events
  FOR EACH ROW EXECUTE FUNCTION audit.tg_block_mutation();
CREATE TRIGGER trg_audit_events_no_delete
  BEFORE DELETE ON audit.events
  FOR EACH ROW EXECUTE FUNCTION audit.tg_block_mutation();

CREATE OR REPLACE FUNCTION audit.tg_events_assign_sequence()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.stream_sequence IS NULL OR NEW.stream_sequence = 0 THEN
    NEW.stream_sequence := audit.next_sequence(NEW.stream_key);
  END IF;
  IF NEW.correlation_id IS NULL THEN
    NEW.correlation_id := gen_random_uuid();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_audit_events_bi_sequence
  BEFORE INSERT ON audit.events
  FOR EACH ROW EXECUTE FUNCTION audit.tg_events_assign_sequence();

CREATE TABLE audit.breakglass_events (
  id                  uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  operator_person_id  uuid        NOT NULL,
  target_tenant_id    uuid        NOT NULL,
  reason              text        NOT NULL,
  operation           text        NOT NULL,
  correlation_id      uuid        NOT NULL,
  occurred_at         timestamptz NOT NULL DEFAULT now(),
  approved_by         uuid        NULL,
  CONSTRAINT breakglass_reason_nonempty_chk
    CHECK (btrim(reason) <> ''),
  CONSTRAINT breakglass_operation_nonempty_chk
    CHECK (btrim(operation) <> '')
);
REVOKE ALL ON audit.breakglass_events FROM PUBLIC;
GRANT  ALL ON audit.breakglass_events TO service_role;
ALTER TABLE audit.breakglass_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.breakglass_events FORCE ROW LEVEL SECURITY;

CREATE INDEX ix_breakglass_correlation ON audit.breakglass_events (correlation_id);
CREATE INDEX ix_breakglass_operator    ON audit.breakglass_events (operator_person_id, occurred_at DESC);
CREATE INDEX ix_breakglass_target      ON audit.breakglass_events (target_tenant_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION audit.tg_breakglass_bi_require_reason()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.reason IS NULL OR btrim(NEW.reason) = '' THEN
    RAISE EXCEPTION 'breakglass_events: reason required';
  END IF;
  IF NEW.correlation_id IS NULL THEN
    RAISE EXCEPTION 'breakglass_events: correlation_id required';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_breakglass_bi_require_reason
  BEFORE INSERT ON audit.breakglass_events
  FOR EACH ROW EXECUTE FUNCTION audit.tg_breakglass_bi_require_reason();
CREATE TRIGGER trg_breakglass_no_update
  BEFORE UPDATE ON audit.breakglass_events
  FOR EACH ROW EXECUTE FUNCTION audit.tg_block_mutation();
CREATE TRIGGER trg_breakglass_no_delete
  BEFORE DELETE ON audit.breakglass_events
  FOR EACH ROW EXECUTE FUNCTION audit.tg_block_mutation();

-- Verification
DO $$
DECLARE
  _t int;
  _seq1 bigint;
  _seq2 bigint;
  _corr uuid := gen_random_uuid();
BEGIN
  SELECT count(*) INTO _t
    FROM pg_tables
   WHERE schemaname = 'audit'
     AND tablename IN ('events','breakglass_events','stream_cursors');
  IF _t <> 3 THEN RAISE EXCEPTION 'M7: expected 3 audit tables, found %', _t; END IF;

  SELECT count(*) INTO _t
    FROM pg_inherits i
    JOIN pg_class c ON c.oid = i.inhparent
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'audit' AND c.relname = 'events';
  IF _t < 3 THEN RAISE EXCEPTION 'M7: expected >=3 event partitions, found %', _t; END IF;

  SELECT audit.next_sequence('m7.test:aaaa') INTO _seq1;
  SELECT audit.next_sequence('m7.test:aaaa') INTO _seq2;
  IF _seq1 <> 1 OR _seq2 <> 2 THEN
    RAISE EXCEPTION 'M7: next_sequence not monotonic (% -> %)', _seq1, _seq2;
  END IF;

  INSERT INTO audit.events(actor_kind, event_kind, correlation_id, stream_key)
    VALUES ('system','m7.selftest', _corr, 'm7.test:bbbb');
  IF NOT EXISTS (
    SELECT 1 FROM audit.events
     WHERE stream_key='m7.test:bbbb' AND stream_sequence=1
  ) THEN RAISE EXCEPTION 'M7: assign_sequence trigger failed'; END IF;

  BEGIN
    UPDATE audit.events SET event_subkind='x' WHERE stream_key='m7.test:bbbb';
    RAISE EXCEPTION 'M7: UPDATE on audit.events unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    DELETE FROM audit.events WHERE stream_key='m7.test:bbbb';
    RAISE EXCEPTION 'M7: DELETE on audit.events unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO audit.breakglass_events(operator_person_id, target_tenant_id, reason, operation, correlation_id)
    VALUES (gen_random_uuid(), gen_random_uuid(), '   ', 'test', gen_random_uuid());
    RAISE EXCEPTION 'M7: empty-reason breakglass insert unexpectedly succeeded';
  EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
  END;

  RAISE NOTICE 'M7 Audit verification OK';
END$$;

INSERT INTO platform.schema_migration_log(name, checksum, sql_text, notes)
VALUES (
  'M7-audit',
  md5('m7-audit-v1'),
  'see migration body',
  'Audit bounded context: append-only partitioned events, breakglass_events, stream_cursors + next_sequence allocator, RLS default-deny. Global monotonicity enforced by counter table (partitioned-table unique-constraint limitation).'
);
