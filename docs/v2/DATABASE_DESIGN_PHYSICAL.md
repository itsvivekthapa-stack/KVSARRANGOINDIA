# Version 2 — Physical Database Schema & SQL Migration Design

**Status:** v1.0 — Approved & Frozen (Phase 3 complete)
**Author role:** Lead Database Engineer
**Predecessors (frozen, authoritative):**
- ADR-005 → ADR-015 (Accepted)
- `ARCHITECTURE-COMPLETION-REPORT.md`
- `DATABASE_DESIGN_LOGICAL.md` v1.0 (Frozen)

**Scope of this document:** Production-ready PostgreSQL physical schema specification and migration blueprint that faithfully implements the frozen logical model. This document does **not** yet execute SQL — it defines the schema, DDL shapes, RLS/security surfaces, triggers, functions, migration order, seed data, and validation strategy required for implementation.

**Non-goals:** Introducing new architectural decisions, simplifying the logical model, or altering aggregate boundaries. Any conflict between this document and the logical design is reported in §26 (Conflicts & Open Items), never silently resolved.

---

## Table of Contents

1. Design Principles & Ground Rules
2. Naming Conventions & Physical Standards
3. Schema Layout
4. PostgreSQL Type Mapping
5. Physical Table Definitions (by bounded context)
6. Primary, Alternate & Foreign Keys
7. Unique & Check Constraints
8. Generated Columns
9. Default Values & Nullability
10. Indexing Strategy
11. Row Level Security — Model
12. Row Level Security — Policies
13. Security-Definer Resolver Implementation
14. Trigger Catalog
15. Stored Functions & Procedures
16. Views (Operational & Reporting)
17. Audit Implementation
18. Break-Glass Implementation
19. Session Lifecycle Enforcement
20. Ingestion Boundary Implementation
21. Migration Ordering & File Layout
22. Seed Data
23. Performance Validation Plan
24. Integrity Validation Plan
25. Rollback Strategy & Deployment Sequencing
26. Testing Strategy for Schema Validation
27. Conflicts, Assumptions & Open Items

---

## 1. Design Principles & Ground Rules

1. **Frozen logical model:** Every physical construct traces to a section of `DATABASE_DESIGN_LOGICAL.md` v1.0. Traceability tags appear as `[LDM §n]` throughout.
2. **Defense in depth (ADR-012):** RLS is primary; service-layer checks are additive; no privileged bypass path.
3. **Deterministic core (ADR-007, ADR-013):** No AI, no non-determinism inside functions/triggers/views.
4. **Tenant + session + orgunit denormalization:** Every operational table carries `tenant_id`, `orgunit_id`, and (where applicable) `session_id` as first-class columns to enable fast RLS and predictable indexing.
5. **Opaque identifiers:** All PKs are `uuid` generated via `gen_random_uuid()`; human-readable codes are separate mutable attributes.
6. **Append-only where the LDM says immutable:** Audit, break-glass, arrangements-published, and archived sessions are enforced immutable at the trigger layer.
7. **No CHECK on time-varying predicates:** `now()`-based validations are triggers, not CHECK constraints (Postgres immutability rule).
8. **Migrations are forward-only in production:** Rollback is achieved by compensating migrations, not by `DROP`ing forward migrations (§25).
9. **No physical simplification:** If the logical model requires a construct, this document specifies it — even when a shortcut exists.

---

## 2. Naming Conventions & Physical Standards

| Object | Convention | Example |
|---|---|---|
| Schema | `snake_case`, bounded-context prefix | `tenancy`, `identity`, `academic`, `ops`, `ingestion`, `audit`, `migration_v1` |
| Table | plural `snake_case` | `academic.sessions`, `ops.arrangements` |
| Column | singular `snake_case` | `tenant_id`, `created_at` |
| Primary key | `id uuid` | — |
| Foreign key column | `<referenced_singular>_id` | `session_id`, `orgunit_id` |
| Index | `ix_<table>_<cols>` / `uq_<table>_<cols>` | `ix_arrangements_tenant_session_date` |
| Constraint | `ck_<table>_<rule>` / `fk_<table>_<ref>` | `ck_sessions_state_valid` |
| Trigger | `trg_<table>_<when>_<action>` | `trg_sessions_biu_validate_lifecycle` |
| Function | verb-first `snake_case` | `resolve_tenant_context()` |
| Enum | `<domain>_enum` | `session_state_enum` |
| View | `v_<subject>` / `mv_<subject>` (materialized) | `v_active_sessions` |

**Global rules:**
- Every table has `id uuid PK default gen_random_uuid()`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`, `created_by uuid`, `updated_by uuid` (nullable only where system-generated).
- Every operational table has `tenant_id uuid not null`, `orgunit_id uuid not null`, `session_id uuid` (nullable only for session-independent entities, explicitly marked).
- All timestamps are `timestamptz`. All dates are `date`. No `timestamp without time zone`.
- All monetary/count values are integer or `numeric(p,s)` — never `float`.
- Text lengths are unbounded (`text`) unless a domain rule sets a maximum, in which case a CHECK enforces it.

---

## 3. Schema Layout

Schemas are used to reflect bounded contexts from the LDM. RLS is enabled per-table; schemas provide grouping and grant scoping only.

| Schema | Purpose | Access pattern |
|---|---|---|
| `tenancy` | Tenants, org-units, org-unit types | Read by resolver; write by platform ops only |
| `identity` | Persons, identities, roles, catalog roles | Auth-triggered writes; user-scoped reads |
| `academic` | Sessions, subjects, sections, rooms, timetables | Session-scoped writes; RLS-gated reads |
| `ops` | Arrangements, drafts, ledgers, weekly counts | High-throughput operational reads/writes |
| `ingestion` | IngestionCandidate, validation results, review actions | Isolated interchange zone (ADR-013) |
| `audit` | AuditEvent, BreakGlassEvent, sequences | Append-only |
| `metrics` | DataQualityMetric, IngestionAccuracyMetric, etc. | Append-only, analytics-only |
| `migration_v1` | Frozen v1 snapshot pointers & mapping tables (ADR-005) | Read-only after cutover |
| `platform` | Resolver, cross-context guards, private security-definer functions, migration ledger | Not exposed to Data API |

All PostgREST-exposed schemas are declared explicitly in Supabase config. `platform`, `audit`, `metrics`, `migration_v1` are **not** exposed to the Data API by default; access is via SECURITY DEFINER functions only.

> **Implementation note (M1–M5):** the physical design originally named this schema `internal`. During Milestone 1 it was materialized as `platform` (which also owns the migration ledger, shared trigger helpers such as `set_updated_at`, `tg_prevent_update`, `tg_prevent_delete`, and — from Milestone 5 — the cross-context archived-session guard `platform.tg_block_when_session_archived`). All subsequent references to `internal.*` in this document should be read as `platform.*`. Behavior, privilege model, and Data API exposure are unchanged.


---

## 4. PostgreSQL Type Mapping

| Logical type | Physical type | Notes |
|---|---|---|
| Identifier | `uuid` | `gen_random_uuid()`; never sequential |
| Short code / label | `text` + `CHECK (length(...) between 1 and N)` | N declared per column |
| Long text | `text` | |
| Boolean | `boolean` | Default explicit |
| Small integer count | `integer` | |
| Large count | `bigint` | Audit sequences |
| Decimal | `numeric(p,s)` | Never `float`/`double` |
| Date (calendar) | `date` | |
| Instant | `timestamptz` | Always UTC-stored |
| Duration | `interval` | |
| Enum (closed set) | Postgres `enum` | Only for genuinely closed sets; open catalogs use lookup tables |
| Structured payload | `jsonb` | Only in `ingestion.*` and `audit.*`; never in canonical domain columns |
| Binary | Object storage reference (`text` URL) | Never `bytea` |

---

## 5. Physical Table Definitions

Each table below lists: purpose, columns (name — type — nullability — notes), and its bounded-context schema. Standard columns (`id`, `created_at`, `updated_at`, `created_by`, `updated_by`) are omitted from the column list but present on every table unless explicitly noted.

### 5.1 `tenancy` schema

**`tenancy.tenants`** — Root tenant boundary (ADR-012). `id` is the `tenant_id` used everywhere. No `tenant_id` self-column.
- `code text not null` — opaque short code (unique)
- `display_name text not null`
- `status text not null` — `active | suspended | archived`
- `region text not null`

**`tenancy.orgunit_types`** — Catalog (ADR-008; LDM §24). Open set governed by platform.
- `key text not null unique` — e.g. `region`, `cluster`, `school`, `wing`
- `display_name text not null`
- `lifecycle text not null default 'active'` — `active | deprecated | retired`

**`tenancy.orgunits`** — Flexible tree (ADR-008).
- `tenant_id uuid not null → tenancy.tenants(id)`
- `parent_id uuid null → tenancy.orgunits(id)`
- `type_key text not null → tenancy.orgunit_types(key)`
- `code text not null`
- `display_name text not null`
- `path ltree not null` — materialized ancestry (see §8 generated column via trigger)
- `depth integer not null`
- `status text not null default 'active'` — `active | inactive`

### 5.2 `identity` schema

**`identity.persons`**
- `tenant_id uuid not null`
- `orgunit_id uuid not null` — primary school of record
- `display_name text not null`
- `given_name text`, `family_name text`
- `email text`, `phone text`
- `status text not null default 'active'` — `active | inactive` (soft delete; LDM §21)

**`identity.identities`** — Auth linkage (1:1 optional with `auth.users`).
- `person_id uuid not null → identity.persons(id)`
- `auth_user_id uuid unique` — references `auth.users(id)` **logically only**; no FK per Supabase policy
- `provider text not null`
- `status text not null default 'active'`

**`identity.roles`** — Catalog (LDM §24).
- `key text not null unique`
- `display_name text not null`
- `scope text not null` — `platform | tenant | orgunit`
- `lifecycle text not null default 'active'`

**`identity.person_roles`** — Assignment.
- `tenant_id uuid not null`
- `orgunit_id uuid not null`
- `person_id uuid not null`
- `role_key text not null → identity.roles(key)`
- `session_id uuid null` — role may be session-scoped
- `valid_from date not null`, `valid_to date` — effective dating (LDM §22)
- `status text not null default 'active'`

### 5.3 `academic` schema

**`academic.sessions`** — AcademicSession aggregate (ADR-014).
- `tenant_id uuid not null`
- `orgunit_id uuid not null`
- `code text not null` — e.g. `2026-27`
- `state session_state_enum not null default 'draft'` — `draft | active | closing | archived`
- `calendar_kind text not null default 'standard'` — flexibility (ADR-014 amendment 5)
- `starts_on date not null`, `ends_on date not null`
- `activated_at timestamptz`, `closing_started_at timestamptz`, `archived_at timestamptz`
- `rollover_from_session_id uuid null → academic.sessions(id)`
- `rollover_finalized_at timestamptz null` — until set, rollback is permitted (ADR-014 amendment 1)
- `health_check_passed_at timestamptz null` — pre-flight (ADR-014 amendment 2)

**`academic.subjects`**, **`academic.rooms`**, **`academic.sections`** — Master data. All carry `tenant_id`, `orgunit_id`, `code`, `display_name`, `status`. Effective-dated changes tracked via **`academic.<entity>_versions`** append tables (LDM §22).

**`academic.timetables`** — Aggregate root per section per session.
- `tenant_id`, `orgunit_id`, `session_id` — all `not null`
- `section_id uuid not null`
- `state text not null` — `draft | published | superseded`
- `published_at timestamptz`
- `superseded_by_id uuid null → academic.timetables(id)`

**`academic.timetable_slots`** — Child of `timetables`.
- All tenant/orgunit/session denorm columns
- `timetable_id uuid not null → academic.timetables(id) on delete cascade`
- `day_of_week smallint not null` (1..7)
- `period smallint not null`
- `subject_id uuid`, `teacher_person_id uuid`, `room_id uuid`
- `is_free boolean not null default false`

### 5.4 `ops` schema

**`ops.arrangements`** — Published arrangement (immutable after publish).
- Full tenant/orgunit/session denorm
- `arrangement_date date not null`
- `status text not null` — `draft | scheduled | active | archived`
- `published_at timestamptz`, `published_by uuid`
- `run_id uuid null → ops.arrangement_runs(id)`
- `source_timetable_id uuid not null`

**`ops.arrangement_runs`** — Deterministic engine output snapshot.
- `cells jsonb not null` — computed by engine (opaque to DB)
- `assignments jsonb not null`
- `engine_version text not null`
- `parity_hash text not null` — reproducibility check

**`ops.arrangement_drafts`** — Edit workflow (ADR-003).
- `arrangement_id uuid not null`
- `base_run_id uuid not null`
- `payload jsonb not null`
- `diff jsonb`
- `status text not null` — `open | published | discarded`

**`ops.weekly_sub_ledger`** — Source of truth for weekly caps (ADR-004).
- `person_id uuid not null` (formerly `teacher_id text`)
- `arrangement_date date not null`
- `period smallint not null`
- UNIQUE `(tenant_id, orgunit_id, person_id, arrangement_date, period)`

**`ops.weekly_sub_count`** — Materialized weekly count.
- `person_id uuid not null`
- `week_start date not null`
- `sub_periods_count integer not null default 0`

### 5.5 `ingestion` schema (ADR-013)

**`ingestion.batches`** — One per uploaded source artifact.
- Full tenant/orgunit/session denorm
- `source_uri text not null`, `source_kind text not null`
- `provider text not null`, `provider_model text not null` — traceability without coupling (ADR-013 amendment 4)
- `candidate_schema_version text not null`
- `state text not null` — `pending | validating | ready_for_review | accepted | rejected | expired`

**`ingestion.candidates`** — Interchange objects (temporary, NOT canonical).
- `batch_id uuid not null`
- `candidate_type text not null` — `teacher | section | timetable_slot | ...`
- `payload jsonb not null`
- `confidence numeric(4,3)` — informational only (ADR-013 amendment 2)
- `provenance jsonb not null` — pointer(s) to source cells/regions

**`ingestion.validation_findings`** — Deterministic pre-review gate (ADR-013 amendment 3).
- `candidate_id uuid not null`
- `severity text not null` — `info | warning | error`
- `rule_key text not null`
- `detail jsonb`

**`ingestion.review_actions`** — Human decisions.
- `candidate_id uuid not null`
- `action text not null` — `accepted | rejected | corrected`
- `reviewer_person_id uuid not null`
- `correction_payload jsonb`
- `reason_code text`

### 5.6 `audit` schema

**`audit.events`** — Append-only.
- `tenant_id uuid` — nullable for platform events
- `orgunit_id uuid`, `session_id uuid`
- `actor_person_id uuid`, `actor_kind text not null` — `user | system | service | operator`
- `event_kind text not null`, `event_subkind text`
- `entity_schema text`, `entity_table text`, `entity_id uuid`
- `correlation_id uuid not null`
- `stream_key text not null` — per-aggregate stream
- `stream_sequence bigint not null` — monotonic per `stream_key` (LDM §25)
- `occurred_at timestamptz not null default now()`
- `payload jsonb`

**`audit.breakglass_events`** — Operator cross-tenant actions (ADR-012 amendment 2).
- `operator_person_id uuid not null`
- `target_tenant_id uuid not null`
- `reason text not null`
- `operation text not null`
- `correlation_id uuid not null`
- `occurred_at timestamptz not null default now()`
- `approved_by uuid` — future workflow hook

### 5.7 `metrics` schema (LDM §26)

Append-only tables:
- `metrics.ingestion_accuracy` — batch-level aggregates
- `metrics.validation_failures` — rule-key rollups
- `metrics.review_workload` — reviewer/day
- `metrics.correction_rates` — per candidate type
- `metrics.resolver_latency` — resolver perf (ADR-012 amendment 5)

Each table carries `tenant_id`, `orgunit_id`, `window_start`, `window_end`, `values jsonb`.

### 5.8 `migration_v1` schema (ADR-005)

- `migration_v1.snapshot_pointers` — object-storage URIs of frozen v1 exports
- `migration_v1.entity_map` — `(v1_kind, v1_key) → (v2_schema, v2_table, v2_id)` for lineage
- `migration_v1.cutover_records` — Permanent Cutover Verification Record (ADR-015 amendment 4)

---

## 6. Primary, Alternate & Foreign Keys

**Primary keys:** `id uuid` on every table. No composite PKs — composite uniqueness is expressed via UNIQUE constraints so surrogate `id` remains addressable.

**Alternate keys (representative):**
- `tenancy.tenants (code)` UNIQUE
- `tenancy.orgunits (tenant_id, parent_id, code)` UNIQUE
- `academic.sessions (tenant_id, orgunit_id, code)` UNIQUE
- `academic.sessions (tenant_id, orgunit_id) WHERE state = 'active'` UNIQUE — at most one active session per school (ADR-014)
- `academic.timetables (tenant_id, orgunit_id, session_id, section_id) WHERE state = 'published'` UNIQUE
- `ops.arrangements (tenant_id, orgunit_id, session_id, arrangement_date) WHERE status IN ('active','scheduled')` UNIQUE
- `ops.weekly_sub_ledger (tenant_id, orgunit_id, person_id, arrangement_date, period)` UNIQUE
- `audit.events (stream_key, stream_sequence)` UNIQUE

**Foreign keys:** All references are `ON DELETE RESTRICT` except:
- Child rows of `academic.timetables` cascade on parent delete (drafts only; published states are trigger-protected against delete).
- Child rows of `ingestion.batches` cascade (interchange only).

**No FK to `auth.users`** (Supabase rule). Logical linkage via `identity.identities.auth_user_id` with a unique index.

---

## 7. Unique & Check Constraints

Representative CHECK constraints (immutable predicates only):

- `ck_sessions_dates` — `ends_on > starts_on`
- `ck_sessions_state_valid` — `state IN ('draft','active','closing','archived')`
- `ck_timetable_slots_day` — `day_of_week BETWEEN 1 AND 7`
- `ck_timetable_slots_period` — `period BETWEEN 1 AND 20`
- `ck_arrangements_status` — restricted enum-like set
- `ck_ingestion_confidence_range` — `confidence IS NULL OR (confidence >= 0 AND confidence <= 1)`
- `ck_persons_email_shape` — `email IS NULL OR position('@' in email) > 1`
- `ck_orgunits_depth_nonneg` — `depth >= 0`
- `ck_breakglass_reason_nonempty` — `length(btrim(reason)) > 0`

Time-varying rules (`now()`-relative, cross-row invariants, immutability of archived data) are enforced via triggers — see §14.

---

## 8. Generated Columns

- `tenancy.orgunits.path ltree` — maintained by trigger (not `GENERATED ALWAYS AS`, because recursive parent lookup is not immutable).
- `ops.weekly_sub_ledger.week_start date` — `GENERATED ALWAYS AS (arrangement_date - ((extract(dow from arrangement_date)::int + 6) % 7)) STORED` — deterministic and immutable.
- `academic.sessions.duration_days integer` — `GENERATED ALWAYS AS ((ends_on - starts_on) + 1) STORED`.

---

## 9. Default Values & Nullability

- All `status`/`state` columns are `NOT NULL` with a domain-appropriate default.
- All `tenant_id`, `orgunit_id`, and (where applicable) `session_id` are `NOT NULL` on operational tables — never nullable. This is the RLS contract.
- Ingestion payloads default to `'{}'::jsonb` where structurally required.
- `updated_at` maintained by `internal.set_updated_at()` trigger on every table (see §14).

---

## 10. Indexing Strategy

**Primary access pattern:** `(tenant_id, orgunit_id, session_id, <date-or-key>)`.

Baseline indexes on every operational table:
- `ix_<t>_tenant` — `(tenant_id)`
- `ix_<t>_tenant_org_session` — `(tenant_id, orgunit_id, session_id)`
- `ix_<t>_tenant_org_session_created` — `(tenant_id, orgunit_id, session_id, created_at DESC)` for feeds

Targeted:
- `ix_arrangements_date` — `(tenant_id, orgunit_id, session_id, arrangement_date)`
- `ix_timetable_slots_lookup` — `(tenant_id, orgunit_id, session_id, timetable_id, day_of_week, period)`
- `ix_person_roles_person` — `(tenant_id, person_id, role_key)`
- `ix_person_roles_orgunit_role` — `(tenant_id, orgunit_id, role_key) WHERE status = 'active'`
- `ix_audit_events_correlation` — `(correlation_id)`
- `ix_audit_events_stream` — `(stream_key, stream_sequence)`
- `ix_orgunits_path_gist` — `USING GIST (path)` for ancestry
- `ix_ingestion_candidates_batch` — `(batch_id, candidate_type)`

**Partial indexes** guard hot-path filters (`WHERE status = 'active'`, `WHERE state = 'published'`).

**No index on `updated_at` alone** — always composite with tenant scope to keep RLS-plan-friendly.

**JSONB:** `GIN` on `ingestion.candidates.payload` and `ingestion.candidates.provenance`. No GIN on canonical domain tables (they have no jsonb).

---

## 11. Row Level Security — Model

**Rule (ADR-012):**
1. RLS `ENABLE` and `FORCE` on every table in `tenancy`, `identity`, `academic`, `ops`, `ingestion`, `metrics`.
2. `audit.*`, `internal.*`, `migration_v1.*`: RLS enabled, all policies deny; access only through SECURITY DEFINER functions.
3. Roles used:
   - `anon` — no access to any application table.
   - `authenticated` — access via policies that call `internal.resolve_tenant_context()` and `internal.has_orgunit_access()`.
   - `service_role` — full DML on canonical tables (used only by trusted server code and edge functions).
4. Every policy calls a **stable, security-definer resolver** (§13). No policy inlines `auth.uid()`-based joins against target tables (avoids recursion; ADR-012 amendment 5 — resolver is critical infrastructure).

---

## 12. Row Level Security — Policies

**Standard policy set for each operational table `T`:**

```
-- SELECT
CREATE POLICY sel_T ON <T> FOR SELECT TO authenticated
USING (
  internal.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'read')
);

-- INSERT
CREATE POLICY ins_T ON <T> FOR INSERT TO authenticated
WITH CHECK (
  internal.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write')
  AND internal.session_is_writable(tenant_id, orgunit_id, session_id)
);

-- UPDATE
CREATE POLICY upd_T ON <T> FOR UPDATE TO authenticated
USING (
  internal.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write')
)
WITH CHECK (
  internal.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'write')
  AND internal.session_is_writable(tenant_id, orgunit_id, session_id)
);

-- DELETE
CREATE POLICY del_T ON <T> FOR DELETE TO authenticated
USING (
  internal.has_orgunit_access(auth.uid(), tenant_id, orgunit_id, 'delete')
);

-- service_role
CREATE POLICY srv_T ON <T> FOR ALL TO service_role USING (true) WITH CHECK (true);
```

**Session-independent tables** (`tenancy.*`, `identity.roles`, `academic.sessions` itself) omit the `session_is_writable` clause. `academic.sessions` UPDATE additionally requires an explicit administrator role check.

**Ingestion tables** additionally restrict `SELECT`/`UPDATE` to reviewers via `internal.has_orgunit_role(auth.uid(), tenant_id, orgunit_id, 'reviewer')`.

**Cross-tenant reads are impossible via the Data API.** Operator cross-tenant work executes exclusively through break-glass SECURITY DEFINER functions that log to `audit.breakglass_events` (§18).

---

## 13. Security-Definer Resolver Implementation

Located in `internal` schema. Not exposed to Data API.

```sql
-- Root resolver: current caller → (person_id, tenant memberships)
CREATE FUNCTION internal.resolve_person(_uid uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = internal, public
AS $$
  SELECT person_id FROM identity.identities
  WHERE auth_user_id = _uid AND status = 'active'
  LIMIT 1
$$;

-- Access check used by every policy
CREATE FUNCTION internal.has_orgunit_access(
  _uid uuid, _tenant uuid, _orgunit uuid, _mode text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = internal, public
AS $$
  WITH me AS (SELECT internal.resolve_person(_uid) AS person_id)
  SELECT EXISTS (
    SELECT 1
    FROM identity.person_roles pr
    JOIN identity.roles r ON r.key = pr.role_key
    JOIN tenancy.orgunits ou ON ou.id = pr.orgunit_id
    JOIN tenancy.orgunits target ON target.id = _orgunit
    WHERE pr.person_id = (SELECT person_id FROM me)
      AND pr.tenant_id = _tenant
      AND pr.status = 'active'
      AND (pr.valid_to IS NULL OR pr.valid_to >= current_date)
      AND target.path <@ ou.path            -- ancestry via ltree
      AND internal.role_grants(r.key, _mode)
  )
$$;

CREATE FUNCTION internal.session_is_writable(_tenant uuid, _orgunit uuid, _session uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = internal, public
AS $$
  SELECT CASE
    WHEN _session IS NULL THEN true
    ELSE EXISTS (
      SELECT 1 FROM academic.sessions s
      WHERE s.id = _session AND s.tenant_id = _tenant AND s.orgunit_id = _orgunit
        AND s.state IN ('draft','active','closing')
    )
  END
$$;
```

**Performance contract (ADR-012 amendment 5):**
- Supporting indexes: `ix_person_roles_person`, `ix_orgunits_path_gist`, `uq_identities_auth_user_id`.
- Resolver latency SLO: p95 < 2ms, p99 < 5ms at 10k person_roles per tenant.
- Continuous monitoring: `metrics.resolver_latency` sampled by pg-stat harness.

---

## 14. Trigger Catalog

| Trigger | Table | When | Purpose |
|---|---|---|---|
| `trg_all_biu_set_updated_at` | every table | BEFORE UPDATE | maintain `updated_at` |
| `trg_orgunits_bi_set_path` | `tenancy.orgunits` | BEFORE INSERT/UPDATE | compute `path` and `depth` |
| `trg_sessions_biu_validate_lifecycle` | `academic.sessions` | BEFORE UPDATE | enforce state machine (draft→active→closing→archived), block invalid transitions |
| `trg_sessions_biu_health_gate` | `academic.sessions` | BEFORE UPDATE | require `health_check_passed_at` before `active` (ADR-014 amendment 2) |
| `trg_sessions_bd_archived_immutable` | `academic.sessions` | BEFORE UPDATE/DELETE | reject changes when `state = 'archived'` (ADR-014 amendment 3) |
| `trg_arrangements_bu_immutable_after_publish` | `ops.arrangements` | BEFORE UPDATE | after publish, only permit `status` transitions to `archived` |
| `trg_operational_bi_check_tenancy_consistency` | all `ops.*`, `academic.*` | BEFORE INSERT/UPDATE | ensure `orgunit.tenant_id = row.tenant_id` and `session.orgunit_id = row.orgunit_id` |
| `trg_arrangements_ai_write_audit` | `ops.arrangements` | AFTER INSERT/UPDATE/DELETE | write to `audit.events` |
| `trg_breakglass_bi_require_reason` | `audit.breakglass_events` | BEFORE INSERT | reject empty reason/correlation |
| `trg_archived_prevent_child_writes` | operational children | BEFORE INSERT/UPDATE/DELETE | block writes when parent session `archived` |
| `trg_ingestion_candidate_bi_version_gate` | `ingestion.candidates` | BEFORE INSERT | reject unsupported `candidate_schema_version` (ADR-013 amendment 6) |
| `trg_ingestion_candidate_bu_frozen_after_review` | `ingestion.candidates` | BEFORE UPDATE | freeze payload once a `review_action` exists |

All triggers are `SECURITY DEFINER` where they must bypass RLS to write audit rows; otherwise `SECURITY INVOKER`.

---

## 15. Stored Functions & Procedures

Categorized:

**Session lifecycle (ADR-014):**
- `academic.session_run_health_check(_session_id uuid) → jsonb`
- `academic.session_activate(_session_id uuid)`
- `academic.session_begin_closing(_session_id uuid)`
- `academic.session_finalize_rollover(_session_id uuid)` — closes the rollback window (amendment 1)
- `academic.session_rollback(_session_id uuid, _reason text)` — permitted only before finalize; audited

**Ingestion (ADR-013):**
- `ingestion.batch_submit(...)`, `ingestion.batch_run_validation(_batch_id)`, `ingestion.candidate_review(_candidate_id, _action, _correction)`
- `ingestion.batch_promote_to_domain(_batch_id)` — deterministic transformation to canonical entities; only entrypoint that writes to `academic.*` from an accepted batch

**Break-glass (ADR-012):**
- `internal.breakglass_begin(_target_tenant uuid, _reason text) → uuid` (returns correlation id)
- `internal.breakglass_end(_correlation_id uuid)`
- Cross-tenant admin actions must call `breakglass_begin` and set the returned correlation id as session variable; a trigger on `audit.events` enforces its presence during break-glass mode

**Cutover (ADR-015):**
- `migration_v1.cutover_record_write(...)` — Cutover Verification Record

**Reset / operational (existing v1 patterns preserved):**
- `ops.reset_weekly_sub_counts(...)` — v2 equivalent, session-scoped
- `ops.apply_weekly_sub_counts(...)` — v2 equivalent

All functions are `SECURITY DEFINER` with explicit `SET search_path` and explicit privilege checks via `internal.has_orgunit_access`.

---

## 16. Views

**Operational views (RLS-transparent — inherit table policies via `security_invoker=true` on PG15+):**
- `academic.v_active_sessions` — one row per orgunit
- `ops.v_todays_arrangement` — active arrangement per orgunit per date
- `identity.v_orgunit_members` — persons with active roles per orgunit
- `academic.v_current_timetable` — published timetable + slots

**Reporting views (deterministic, read-only):**
- `metrics.v_ingestion_accuracy_rollup` — for ADR-015 pass criteria dashboards
- `metrics.v_resolver_latency_rollup`

No materialized views in v1 of the physical design — introduced only when a measured query justifies it.

---

## 17. Audit Implementation

- `audit.events` written by AFTER triggers on all canonical mutations and by SECURITY DEFINER functions for logical events.
- `stream_key` format: `<schema>.<table>:<entity_id>` (per-aggregate stream).
- `stream_sequence` allocated via `audit.next_sequence(_stream_key)` using a per-stream advisory-lock + counter table `audit.stream_cursors(stream_key text primary key, next_seq bigint not null)` — guarantees monotonicity under concurrency (LDM §25).
- `correlation_id` sourced from `current_setting('app.correlation_id', true)` — set by service layer at the start of each request/job.
- Retention: append-only; no delete/update policy. Partitioned by `occurred_at` monthly (`PARTITION BY RANGE`).

---

## 18. Break-Glass Implementation

Model (ADR-012 amendment 2):
1. Operator calls `internal.breakglass_begin(target_tenant, reason)`; function:
   - Checks operator role (`platform_operator`).
   - Generates `correlation_id`.
   - Inserts a `breakglass_events` row with all mandatory fields.
   - Sets `app.breakglass_correlation_id` session GUC.
2. During break-glass, `internal.has_orgunit_access` grants read access across the target tenant only if the GUC is set and matches an open break-glass event; every read/write additionally writes to `audit.events` with `actor_kind='operator'` and the same `correlation_id`.
3. `internal.breakglass_end(correlation_id)` closes the window (sets `closed_at`) and clears the GUC.
4. Approval hook: `approved_by uuid` column reserved for future workflow (no code path uses it yet — this is architecture-level, not implementation).

---

## 19. Session Lifecycle Enforcement

Enforced through the state-machine trigger `trg_sessions_biu_validate_lifecycle`:

Allowed transitions: `draft → active → closing → archived`. Additional allowed: `active → draft` **only if** `rollover_finalized_at IS NULL` and via `academic.session_rollback()`.

Health gate: transition to `active` requires `health_check_passed_at` set within the last 24h.

Archival: setting `state = 'archived'` sets `archived_at = now()` and locks the row. All child-operational tables' write triggers reject writes when parent session is archived.

---

## 20. Ingestion Boundary Implementation

- `ingestion.*` tables are physically isolated from `academic.*` — no FK from ingestion into canonical schemas (ADR-013 amendment 1: candidates are temporary interchange).
- The only bridge is `ingestion.batch_promote_to_domain(_batch_id)`. It:
  1. Verifies batch state = `accepted`.
  2. Verifies every candidate has a corresponding `review_actions` row with `action IN ('accepted','corrected')`.
  3. Transforms deterministically to canonical rows in `academic.*` / `identity.*` inside a single transaction.
  4. Marks batch as `promoted_at = now()`.
- No candidate confidence value influences the transformation (ADR-013 amendment 2).
- Schema version rejection is enforced at INSERT via `trg_ingestion_candidate_bi_version_gate`, which consults a small allowlist table `ingestion.supported_schema_versions`.

---

## 21. Migration Ordering & File Layout

Migrations are numbered and each is a single transactional file (unless noted). Layout under `supabase/migrations/`:

```
2027xxxxx_v2_000_extensions.sql            -- pgcrypto, ltree, pg_trgm (if needed)
2027xxxxx_v2_001_schemas.sql               -- create schemas + revokes
2027xxxxx_v2_010_enums.sql                 -- session_state_enum, etc.
2027xxxxx_v2_020_internal_utilities.sql    -- set_updated_at, resolver stubs
2027xxxxx_v2_030_tenancy.sql               -- tables + FKs + indexes + RLS + policies + grants
2027xxxxx_v2_040_identity.sql
2027xxxxx_v2_050_academic.sql
2027xxxxx_v2_060_ops.sql
2027xxxxx_v2_070_ingestion.sql
2027xxxxx_v2_080_audit.sql                 -- includes stream_cursors + partitioning setup
2027xxxxx_v2_090_metrics.sql
2027xxxxx_v2_100_migration_v1_bridge.sql
2027xxxxx_v2_110_resolver_final.sql        -- fills resolver bodies once all tables exist
2027xxxxx_v2_120_triggers.sql              -- attaches triggers (needs all tables + functions)
2027xxxxx_v2_130_views.sql
2027xxxxx_v2_140_seed_catalogs.sql         -- roles, orgunit_types, reason codes, schema versions
2027xxxxx_v2_150_verify_grants.sql         -- assertion migration: fails if any public-schema table lacks GRANTs
```

**Ordering rule:** every migration is self-contained for tables it creates (CREATE → GRANT → ENABLE RLS → POLICY, per platform rule). Cross-cutting attachments (triggers referencing multiple schemas) are collected in `_120_triggers.sql`.

---

## 22. Seed Data

Loaded in `_140_seed_catalogs.sql`:

- `identity.roles`: `platform_operator`, `tenant_admin`, `orgunit_admin`, `teacher`, `reviewer`, `read_only`
- `tenancy.orgunit_types`: `region`, `cluster`, `school`, `wing`, `department`
- `ingestion.supported_schema_versions`: initial `1.0.0`
- Reason-code catalog for `ingestion.review_actions` and `audit.breakglass_events`
- No tenant, orgunit, or person seeds — those come exclusively through ingestion or admin bootstrap.

---

## 23. Performance Validation Plan

1. **Resolver microbenchmarks** — `pgbench` script exercising `internal.has_orgunit_access` at 10k / 100k / 1M person_roles per tenant. Track p50/p95/p99.
2. **RLS overhead measurement** — same query with/without policies via `SET LOCAL row_security = off` inside a superuser session; overhead budget ≤ 15%.
3. **Explain-plan snapshots** — captured in `docs/v2/perf/` for top 20 canonical queries; regression fails CI if plan changes shape (Seq Scan appears on RLS-critical path).
4. **Index coverage audit** — assertion migration verifies every FK column has an index.
5. **Continuous** — `metrics.resolver_latency` sampled hourly post-deploy.

---

## 24. Integrity Validation Plan

- **Tenancy consistency test suite:** for every operational table, assert `orgunit.tenant_id = row.tenant_id`. Runs as a nightly job and in CI against a seeded fixture.
- **Session consistency test suite:** for every operational table with `session_id`, assert `session.orgunit_id = row.orgunit_id`.
- **Archived immutability test:** attempt updates to rows in an archived session; expect rejection.
- **Ingestion isolation test:** attempt to reference `ingestion.candidates.id` from any `academic.*` FK — schema catalog scan asserts no such FK exists.
- **Audit monotonicity test:** parallel inserts into the same `stream_key` yield strictly increasing `stream_sequence`.
- **Break-glass round-trip test:** cross-tenant read without `breakglass_begin` is denied; with it, both an `audit.events` and a `breakglass_events` row appear with matching `correlation_id`.

---

## 25. Rollback Strategy & Deployment Sequencing

**Deployment sequence per environment (staging → shadow → pilot → prod):**
1. Apply migrations in order; abort on first failure.
2. Run `_150_verify_grants.sql` assertion migration.
3. Run integrity test suite (§24) against seeded fixture.
4. Run resolver benchmarks (§23) against fixture; fail deploy if SLO breach.
5. Enable feature flags per school under the ADR-015 shadow-mode gate.

**Rollback model (forward-only):**
- Each schema migration ships with a paired **compensating migration** in `docs/v2/rollback/` (not auto-applied). Example: `030_tenancy.sql` ↔ `030_tenancy_rollback.sql`.
- Compensating migrations are reviewed and land in the migration folder only if invoked; they carry a new timestamp so history remains linear.
- Data rollback is out of scope for schema migrations; data restore is handled by Supabase PITR + `migration_v1.snapshot_pointers`.
- Session rollback (ADR-014 amendment 1) is a runtime operation via `academic.session_rollback()`, not a schema migration.

---

## 26. Testing Strategy for Schema Validation

**Layers:**
1. **Static:** `sqlfluff` lint on every migration; grep-based assertions (no `float`, no `timestamp` without tz, every `CREATE TABLE public.*` followed by `GRANT`).
2. **Migration replay:** ephemeral Postgres container replays all migrations from scratch on every PR.
3. **Fixture-driven functional tests:** seeded 3-tenant / 5-school / 2-session fixture; pytest suite exercising:
   - RLS deny/allow matrices per role
   - Resolver correctness
   - Trigger enforcement (session state machine, archived immutability, ingestion version gate)
   - Break-glass end-to-end
4. **Property tests:** Hypothesis-style generators for `stream_sequence` monotonicity and tenancy-consistency invariants.
5. **Shadow-mode contract tests (ADR-015):** parity harness comparing v1 vs v2 arrangement outputs on real school data.

Test suites live in `tests/v2/db/` and are required to pass before any migration merges.

---

## 27. Conflicts, Assumptions & Open Items

**No conflicts with the frozen logical design were identified during this physical design pass.**

**Assumptions (explicit, subject to review):**
1. `ltree` is acceptable for org-unit ancestry. If prohibited, a closure table `tenancy.orgunit_ancestry` replaces it with equivalent semantics; RLS resolver signature unchanged.
2. `pgcrypto` and `ltree` extensions are permitted in this Postgres instance.
3. Supabase `auth.users` remains the only auth surface; break-glass operators are modeled as regular `auth.users` with the `platform_operator` role — they do **not** get service-role tokens.
4. Audit partitioning starts monthly; can be re-tuned without schema break.
5. `security_invoker=true` on views is available (PG15+). If PG version is older, views are re-authored as SECURITY DEFINER functions returning setof.

**Open items to confirm before Phase 4 (SQL Finalization):**
- Confirm PG extension allowlist on Lovable Cloud.
- Confirm Supabase Data API exposure list for schemas (§3).
- Confirm operator identity model (`platform_operator` as an `identity.roles` row vs. a separate operator table). Current design: role.

---

## Traceability Matrix (abbreviated)

| ADR / LDM ref | Physical construct |
|---|---|
| ADR-005 | `migration_v1` schema; feature-flag deploy path (§25) |
| ADR-007 | Deterministic functions; ingestion isolation (§20) |
| ADR-008 | `tenancy.orgunit_types` catalog; ltree path (§5.1) |
| ADR-012 | RLS model (§11–12); resolver (§13); break-glass (§18) |
| ADR-013 | Ingestion schema (§5.5, §20); version gate (§14) |
| ADR-014 | Session state machine (§14, §19); rollback function (§15) |
| ADR-015 | Cutover Verification Record (§5.8); shadow-mode contract tests (§26) |
| LDM §21 | Soft-delete `status` columns (§5) |
| LDM §22 | `<entity>_versions` tables; effective dating (§5.3) |
| LDM §23 | Opaque uuid PKs (§4, §6) |
| LDM §24 | Catalog governance columns (`lifecycle`) (§5.1, §5.2) |
| LDM §25 | `stream_key` + `stream_sequence` monotonicity (§17) |
| LDM §26 | `metrics` schema (§5.7) |
| LDM §27 | Perf/availability/observability plans (§23) |

---

---

## 28. Extension Compatibility & Fallbacks (Amendment A1)

Every PostgreSQL extension used by the physical design has a documented fallback so a hosting environment without the extension can still run v2 with graceful degradation.

| Extension | Primary use | Fallback if unavailable |
|---|---|---|
| `pgcrypto` | `gen_random_uuid()` for opaque PKs; digest for audit hashes | Use `uuid-ossp` (`uuid_generate_v4()`); if neither is available, generate UUIDv4 in the application layer and pass as parameter. Audit hashes fall back to SHA-256 computed in edge functions. |
| `ltree` | OrgUnit tree path, subtree containment (`@>`), governance grant resolution | Fallback to `path text[]` with a GIN index and recursive-CTE ancestor/descendant queries. Resolver contract remains identical; only the operator changes (`array_contains` in lieu of `<@`). |
| `pg_trgm` | Fuzzy search over teacher / room / subject names in admin UI | Fallback to `LOWER(...) LIKE '%q%'` with a functional B-tree index. Search remains correct; only ranking quality degrades. Not used inside RLS or the resolver, so isolation is unaffected. |
| `btree_gist` (optional) | Exclusion constraints for overlapping schedule slots | Fallback to trigger-based validation performing the same overlap check inside a `SERIALIZABLE` transaction. |
| `pg_stat_statements` (observability) | Slow-query surface for perf monitoring | Fallback to Supabase built-in logs plus application-side timing. Not load-bearing for correctness. |

**Rule:** no extension may appear in an RLS policy, a `SECURITY DEFINER` function, or a constraint without an entry in this table. Adding a new extension requires updating this section in the same migration.

---

## 29. Schema Evolution Policy (Amendment A2)

Long-term evolution rules for the physical schema:

1. **Backward compatibility window.** Any column, table, function, or RPC read by shipped clients must remain readable for at least one full release after deprecation is announced. Removals happen in a later migration, never in the same one that introduces the replacement.
2. **Column deprecation.** Deprecated columns are marked with a `COMMENT ON COLUMN … IS 'DEPRECATED <date>: use <replacement>'`, kept nullable, and excluded from new writes at the application layer. Physical removal is a separate migration after the compatibility window.
3. **Table replacement.** Replace-in-place is forbidden for tenant-bearing tables. Introduce the new table alongside the old; dual-write during the transition; cut reads over via feature flag; drop the old table in a later migration. Historical data is preserved via a one-shot backfill migration.
4. **Migration versioning.** Migrations are strictly ordered (`NNN_slug.sql`), never renumbered, never edited after merge. Fixes to a shipped migration are new migrations, not amendments. Every migration records itself in `platform.schema_migration_log` (id, checksum, applied_at, applied_by).
5. **Feature-flagged schema rollout.** Schema changes that alter behaviour visible to end users ship behind a `platform.feature_flags` row keyed by `(flag, orgunit_id)`. The migration creates the flag `OFF` by default; enablement is an operational action, not a code deploy. This aligns with ADR-005 (per-school cutover) and ADR-015 (shadow mode).
6. **Breaking changes.** Any change that cannot preserve backward compatibility requires its own ADR before the migration is written.

---

## 30. Operational Limits & Engineering Assumptions (Amendment A3)

Not hard limits; these are the operating assumptions the physical design is sized against. Exceeding them is not a failure but a signal to revisit indexes, partitioning, and resolver perf.

| Dimension | Assumption |
|---|---|
| Teachers per school | ≤ 200 (typical 40–120) |
| Sections per school | ≤ 80 |
| Rooms per school | ≤ 150 |
| Timetable cells per active session per school | ≤ 60,000 (≈ 200 teachers × 6 days × 8 periods × 6 weeks steady-state) |
| Arrangements per school per academic day | ≤ 60 |
| Ingestion candidates per import batch | ≤ 20,000 rows |
| Concurrent administrators per school | ≤ 10 |
| Concurrent administrators platform-wide (pilot) | ≤ 500 |
| Schools per tenant (national rollout target) | ≤ 1,500 |
| OrgUnit tree depth | ≤ 8 levels |
| Governance grants per principal | ≤ 50 |
| Audit events per school per day | ≤ 25,000 |
| Break-glass events per operator per day (alert threshold) | > 20 |
| RLS resolver p95 target | ≤ 3 ms |
| Arrangement generation p95 target | ≤ 4 s per school-day |

Partitioning strategy (§16) and index plan (§10) are sized to these numbers with 3× headroom. Revisit this table when any dimension is projected to exceed 2× the stated assumption.

---

## 31. Backup, PITR & Disaster Recovery Integration (Amendment A4)

Migrations and recovery are treated as one system.

**Pre-migration:**
- Every migration deploy must be preceded by a confirmed successful base backup within the last 24 h. The deploy pipeline reads Supabase backup status and fails closed if none is available.
- The migration's SQL is captured verbatim in `platform.schema_migration_log` before execution, so a PITR restore to just before the migration can be replayed deterministically.
- For destructive migrations (drops, non-additive alters, backfills over > 100k rows), a logical export of affected tables is written to the `platform-backups` storage bucket, scoped by tenant, retained 30 days.

**During migration:**
- All migrations run inside a single transaction unless explicitly annotated `-- NON-TRANSACTIONAL` with reason (e.g. `CREATE INDEX CONCURRENTLY`, extension install). Non-transactional migrations declare their own idempotency and recovery steps in a header comment.
- `SET LOCAL statement_timeout` and `SET LOCAL lock_timeout` are required on every migration to bound the blast radius.

**Post-migration:**
- A verification migration (`NNN_verify_<slug>.sql`) runs immediately after, asserting row counts, constraint existence, index presence, RLS status, and resolver latency budget. Failure blocks release.
- The backup schedule is re-armed and a fresh base backup is triggered so PITR anchor points bracket every schema change.

**Disaster recovery:**
- RPO target: ≤ 5 minutes (WAL-based PITR).
- RTO target: ≤ 60 minutes for a single-tenant restore into a scratch schema; ≤ 4 hours for a full-project restore.
- Tenant-scoped restores use logical exports from the `platform-backups` bucket replayed into a quarantine schema, then merged under operator authority with a break-glass event per §5.6.
- Shadow-mode cutover (ADR-015) treats the frozen v1 archive as an additional recovery source: a botched v2 cutover restores by re-pointing the school to its v1 archive per ADR-005.

**Verification:**
- Quarterly game-day: restore a random production school into a scratch project and re-run the isolation test battery (§26) against it. A failed game-day blocks the next feature release.

---

## 32. Appendix — SQL Coding Standards (Amendment A5)

Consistency rules enforced by review and, where possible, by CI lint (`sqlfluff` + a small in-repo checker).

1. **Naming.** Tables `snake_case`, singular for aggregates (`arrangement`) or plural where it improves readability at call sites (`arrangements`), consistent within a schema. Columns `snake_case`. Primary keys always `id`. Foreign keys `<referenced_table>_id`. Indexes `ix_<table>_<cols>`; unique indexes `ux_<table>_<cols>`; check constraints `ck_<table>_<rule>`; foreign keys `fk_<table>_<ref>`.
2. **Idempotent migrations.** Prefer `CREATE ... IF NOT EXISTS` and `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` for additive changes. Destructive statements are explicit and never guarded by `IF EXISTS` unless deliberately re-runnable.
3. **Transactions.** Every migration wraps in an explicit transaction unless it uses a statement that forbids one (see §31). No migration mixes DDL and long-running DML without a comment justifying it.
4. **Deterministic functions.** Functions used in indexes, generated columns, or RLS policies are marked `IMMUTABLE` or `STABLE` as appropriate. Anything using `now()`, `random()`, or `auth.uid()` is `STABLE` at best and must never be used in an index expression.
5. **`SECURITY DEFINER`.** Used only when the caller cannot have direct table privileges (e.g. the resolver, break-glass RPCs, cross-tenant admin functions). Every `SECURITY DEFINER` function must (a) set `search_path = public, pg_temp` explicitly, (b) validate inputs, (c) revoke `EXECUTE` from `PUBLIC` and grant only to intended roles, (d) log to `audit.event` when it performs cross-tenant work.
6. **`search_path`.** Every function sets `SET search_path = ...` explicitly. No function relies on the caller's search path.
7. **RLS policies.** Every policy names the ADR-011 resolver by function name; no policy inlines tenancy logic. Policies are separated per action (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) rather than combined into `FOR ALL` unless the rule is genuinely identical.
8. **Timestamps.** All timestamp columns are `timestamptz`, stored in UTC. `created_at` and `updated_at` are mandatory on mutable tables; `updated_at` is maintained by a shared trigger, never by the application.
9. **Booleans and nullability.** Booleans are `NOT NULL DEFAULT false` unless a tri-state is genuinely required. New columns on existing tables ship with a default so backfills are unnecessary or bounded.
10. **Comments.** Every table, non-obvious column, and every function carries a `COMMENT ON ...` describing its purpose and any invariants. Comments are treated as part of the schema and reviewed accordingly.
11. **Grants.** Every `CREATE TABLE` in a public-facing schema is followed in the same migration by explicit `GRANT` statements to `authenticated` and `service_role` (and `anon` only when a policy allows anon reads). Missing grants fail the verification migration.
12. **Formatting.** Keywords uppercase; identifiers lowercase; one column per line in `CREATE TABLE`; trailing commas allowed; `sqlfluff` config in the repo is authoritative.

---

## 33. Implementation Readiness Checklist (Amendment A6)

Final engineering gate before Phase 4 (production SQL) begins. Every item must be checked, with a link to the artifact that proves it.

- [x] **Architecture approved.** ADR-005 → ADR-015 all `Accepted`; ARCHITECTURE-COMPLETION-REPORT filed.
- [x] **Logical design frozen.** `DATABASE_DESIGN_LOGICAL.md` v1.0 approved and frozen per owner directive.
- [x] **Physical design approved.** This document, v1.0, incorporating amendments A1–A6.
- [x] **Migration ordering defined.** §15 (migration file layout) and §25 (deployment sequencing).
- [x] **Security model defined.** §11 (RLS), §12 (policies), §13 (resolver), §18 (break-glass), §32 (SECURITY DEFINER rules).
- [x] **Testing strategy defined.** §26 (contract, isolation, resolver, migration, and game-day tests).
- [x] **Performance plan defined.** §10 (indexes), §16 (partitioning), §23 (NFRs), §30 (operational limits), plus resolver p95 budget.
- [x] **Backup & recovery integration defined.** §31 (PITR, RPO/RTO, verification migrations, quarterly game-day).
- [x] **Extension fallbacks documented.** §28.
- [x] **Schema evolution policy documented.** §29.
- [x] **SQL coding standards documented.** §32.
- [x] **Traceability matrix complete.** Every physical construct maps back to an ADR or LDM section.

**Gate decision:** all items ✅ — cleared to begin Phase 4 (production SQL implementation and migration creation).

---

**End of Physical Database Schema & SQL Migration Design v1.0 — Approved and Frozen.**

