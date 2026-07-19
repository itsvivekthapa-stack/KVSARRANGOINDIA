-- Milestone 8 (Metrics) — append-only analytics surface (LDM §26, PDM §5.7)
-- No FKs to canonical schemas: metrics are derived, tenant_id/orgunit_id are opaque scoping keys.

-- ---------------------------------------------------------------------------
-- Generic append-only guard (metrics-scoped; audit has its own in audit schema)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION metrics.tg_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'metrics.% is append-only (op=%)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'check_violation';
END;
$$;

-- ---------------------------------------------------------------------------
-- Shared column contract per PDM §5.7:
--   id, tenant_id, orgunit_id, window_start, window_end, source, values jsonb,
--   supersedes_id (nullable self-ref for additive corrections, LDM §26),
--   recorded_at, recorded_by (opaque principal id, no FK to identity to
--   preserve metrics/canonical decoupling).
-- ---------------------------------------------------------------------------

-- 1. Ingestion accuracy ------------------------------------------------------
CREATE TABLE metrics.ingestion_accuracy (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL,
  orgunit_id     uuid NOT NULL,
  window_start   timestamptz NOT NULL,
  window_end     timestamptz NOT NULL,
  source         text NOT NULL,
  values         jsonb NOT NULL,
  supersedes_id  uuid REFERENCES metrics.ingestion_accuracy(id),
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  recorded_by    uuid,
  CONSTRAINT ingestion_accuracy_window_ck CHECK (window_end > window_start),
  CONSTRAINT ingestion_accuracy_values_ck CHECK (jsonb_typeof(values) = 'object')
);
CREATE INDEX ingestion_accuracy_tenant_window_idx
  ON metrics.ingestion_accuracy (tenant_id, orgunit_id, window_start DESC);

-- 2. Validation failures -----------------------------------------------------
CREATE TABLE metrics.validation_failures (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL,
  orgunit_id     uuid NOT NULL,
  window_start   timestamptz NOT NULL,
  window_end     timestamptz NOT NULL,
  source         text NOT NULL,
  rule_key       text NOT NULL,
  values         jsonb NOT NULL,
  supersedes_id  uuid REFERENCES metrics.validation_failures(id),
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  recorded_by    uuid,
  CONSTRAINT validation_failures_window_ck CHECK (window_end > window_start),
  CONSTRAINT validation_failures_values_ck CHECK (jsonb_typeof(values) = 'object')
);
CREATE INDEX validation_failures_tenant_rule_idx
  ON metrics.validation_failures (tenant_id, orgunit_id, rule_key, window_start DESC);

-- 3. Review workload ---------------------------------------------------------
CREATE TABLE metrics.review_workload (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL,
  orgunit_id     uuid NOT NULL,
  window_start   timestamptz NOT NULL,
  window_end     timestamptz NOT NULL,
  source         text NOT NULL,
  reviewer_ref   uuid,   -- opaque; no FK to identity.persons
  values         jsonb NOT NULL,
  supersedes_id  uuid REFERENCES metrics.review_workload(id),
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  recorded_by    uuid,
  CONSTRAINT review_workload_window_ck CHECK (window_end > window_start),
  CONSTRAINT review_workload_values_ck CHECK (jsonb_typeof(values) = 'object')
);
CREATE INDEX review_workload_tenant_reviewer_idx
  ON metrics.review_workload (tenant_id, orgunit_id, reviewer_ref, window_start DESC);

-- 4. Correction rates --------------------------------------------------------
CREATE TABLE metrics.correction_rates (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL,
  orgunit_id     uuid NOT NULL,
  window_start   timestamptz NOT NULL,
  window_end     timestamptz NOT NULL,
  source         text NOT NULL,
  candidate_kind text NOT NULL,
  values         jsonb NOT NULL,
  supersedes_id  uuid REFERENCES metrics.correction_rates(id),
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  recorded_by    uuid,
  CONSTRAINT correction_rates_window_ck CHECK (window_end > window_start),
  CONSTRAINT correction_rates_values_ck CHECK (jsonb_typeof(values) = 'object')
);
CREATE INDEX correction_rates_tenant_kind_idx
  ON metrics.correction_rates (tenant_id, orgunit_id, candidate_kind, window_start DESC);

-- 5. Resolver latency (ADR-012 amendment 5) ----------------------------------
CREATE TABLE metrics.resolver_latency (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL,
  orgunit_id     uuid NOT NULL,
  window_start   timestamptz NOT NULL,
  window_end     timestamptz NOT NULL,
  source         text NOT NULL,
  values         jsonb NOT NULL,   -- {p50_us, p95_us, p99_us, samples, budget_us}
  supersedes_id  uuid REFERENCES metrics.resolver_latency(id),
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  recorded_by    uuid,
  CONSTRAINT resolver_latency_window_ck CHECK (window_end > window_start),
  CONSTRAINT resolver_latency_values_ck CHECK (jsonb_typeof(values) = 'object')
);
CREATE INDEX resolver_latency_tenant_window_idx
  ON metrics.resolver_latency (tenant_id, orgunit_id, window_start DESC);

-- ---------------------------------------------------------------------------
-- Attach append-only guards (block UPDATE + DELETE) to every metrics table.
-- ---------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'ingestion_accuracy',
    'validation_failures',
    'review_workload',
    'correction_rates',
    'resolver_latency'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON metrics.%I
         FOR EACH ROW EXECUTE FUNCTION metrics.tg_block_mutation()',
      t || '_append_only', t
    );
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- Grants + RLS default-deny. Metrics schema is NOT exposed to PostgREST;
-- reads go through SECURITY DEFINER analytics views in a later milestone.
-- ---------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'ingestion_accuracy',
    'validation_failures',
    'review_workload',
    'correction_rates',
    'resolver_latency'
  ] LOOP
    EXECUTE format('REVOKE ALL ON metrics.%I FROM PUBLIC', t);
    EXECUTE format('GRANT  ALL ON metrics.%I TO service_role', t);
    EXECUTE format('ALTER TABLE metrics.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE metrics.%I FORCE  ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- Ledger entry
-- ---------------------------------------------------------------------------
INSERT INTO platform.schema_migration_log(name, checksum, sql_text, notes)
VALUES (
  'M8-metrics',
  md5('m8-metrics-v1'),
  'see migration body',
  'Metrics bounded context: five append-only tables (ingestion_accuracy, validation_failures, review_workload, correction_rates, resolver_latency) per LDM §26 / PDM §5.7. Append-only enforced by BEFORE UPDATE/DELETE triggers; RLS default-deny; corrections additive via supersedes_id self-references. No FKs to canonical schemas.'
);

-- ---------------------------------------------------------------------------
-- Verification — fail deploy on regression
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  n int;
BEGIN
  -- 1. All five tables exist in metrics schema
  SELECT count(*) INTO n
    FROM pg_tables
   WHERE schemaname = 'metrics'
     AND tablename IN ('ingestion_accuracy','validation_failures',
                       'review_workload','correction_rates','resolver_latency');
  IF n <> 5 THEN
    RAISE EXCEPTION 'M8 verify: expected 5 metrics tables, found %', n;
  END IF;

  -- 2. RLS enabled + forced on every table
  SELECT count(*) INTO n
    FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
   WHERE ns.nspname = 'metrics'
     AND c.relkind = 'r'
     AND c.relrowsecurity
     AND c.relforcerowsecurity;
  IF n <> 5 THEN
    RAISE EXCEPTION 'M8 verify: RLS not enabled+forced on all 5 tables (got %)', n;
  END IF;

  -- 3. Append-only triggers present
  SELECT count(*) INTO n
    FROM pg_trigger tg
    JOIN pg_class  c  ON c.oid = tg.tgrelid
    JOIN pg_namespace ns ON ns.oid = c.relnamespace
   WHERE ns.nspname = 'metrics'
     AND tg.tgname LIKE '%_append_only'
     AND NOT tg.tgisinternal;
  IF n <> 5 THEN
    RAISE EXCEPTION 'M8 verify: append-only trigger missing (got %)', n;
  END IF;

  -- 4. Runtime proof of append-only (UPDATE blocked)
  BEGIN
    INSERT INTO metrics.resolver_latency(tenant_id, orgunit_id, window_start,
                                         window_end, source, values)
    VALUES (gen_random_uuid(), gen_random_uuid(),
            now() - interval '1 hour', now(),
            'm8-verify',
            '{"p50_us":100,"p95_us":250,"samples":1}'::jsonb);

    BEGIN
      UPDATE metrics.resolver_latency
         SET values = '{"p50_us":9999}'::jsonb
       WHERE source = 'm8-verify';
      RAISE EXCEPTION 'M8 verify: UPDATE on metrics.resolver_latency was NOT blocked';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    BEGIN
      DELETE FROM metrics.resolver_latency WHERE source = 'm8-verify';
      RAISE EXCEPTION 'M8 verify: DELETE on metrics.resolver_latency was NOT blocked';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
  END;

  -- 5. Cleanup verify row via superuser-only path: allowed because trigger
  --    blocks DELETE for all; we leave the row (append-only). Assert it stayed.
  SELECT count(*) INTO n FROM metrics.resolver_latency WHERE source = 'm8-verify';
  IF n <> 1 THEN
    RAISE EXCEPTION 'M8 verify: expected verify row to persist, found %', n;
  END IF;

  RAISE NOTICE 'M8 verify: OK';
END $$;