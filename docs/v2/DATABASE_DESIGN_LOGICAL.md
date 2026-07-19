---
Status: Approved (with minor amendments, 2026-07-19) — physical schema work may proceed
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
Phase: 2 — Database Design (Logical)
Supersedes: none (net-new for v2)
---


# KVS ARRANGO Version 2 — Logical Database Design

> This document is the **logical** database design for v2. It is technology-agnostic in intent: no SQL, no PostgreSQL-specific syntax, no RLS policy text, no indexes expressed as `CREATE INDEX`. It defines *what* the database must model and *why*, in strict conformance with the accepted ADR set (ADR-005 through ADR-015). The **physical** schema and SQL migrations are the next phase and require separate approval.

---

## 0. Conformance Matrix

Every design decision below is traced to the ADRs it implements. This section is the contract.

| ADR | Enforced by |
|-----|-------------|
| ADR-005 (per-school cutover, v1 frozen) | §11 Migration Strategy, §17 Storage Model (v1 snapshot), §10 Session Strategy |
| ADR-006 (domain-first before tenancy) | §3 Aggregates modelled around domain, tenancy applied as cross-cutting concern in §9 |
| ADR-007 (deterministic core, AI at edges) | §3 Ingestion aggregates separated from Canonical aggregates; §7 FKs never cross that line |
| ADR-008 (flexible OrgUnit tree; encoding deferred) | §4 OrgUnit entity is self-referential, no hardcoded levels or codes |
| ADR-009 (phased pilot) | §11 Pilot cohort flagging; §17 shadow-mode readout tables |
| ADR-010 (boring infra) | §17 Storage Model uses only relational primitives + object storage; no exotic engines |
| ADR-011 (identity, roles, OrgUnit-scoped permissions) | §4 Identity aggregate, §11 Permission relationships, §5 Keys |
| ADR-012 (tenant isolation contract) | §9 Multi-tenant strategy, §18 Security, resolver in §7 |
| ADR-013 (ingestion contract) | §3 IngestionCandidate as interchange aggregate, §16 data integrity, §14 versioning |
| ADR-014 (session lifecycle) | §10 Session strategy; session_id as mandatory join key in §7 |
| ADR-015 (shadow mode + cutover verification) | §17 CutoverVerificationRecord, shadow telemetry tables |
| Review amendments (2026-07-19) | §21 Soft delete, §22 Master data versioning, §23 Identifier strategy, §24 Catalog governance, §25 Event ordering, §26 Data quality metrics, §27 Non-functional requirements |

If a later decision conflicts with any row above, that decision is wrong until the corresponding ADR is superseded.


---

## 1. Complete Domain Model

The v2 domain is organised into **six bounded contexts**. Each context owns its aggregates; entities are never shared across contexts by reference — they cross via well-defined keys.

### 1.1 Contexts

1. **Tenancy & Organisation** — who exists, how they are grouped, who they are.
2. **Identity & Access** — authentication subjects, roles, scoped permissions, audit of who did what.
3. **Academic Structure** — the school's teaching reality: sections, subjects, rooms, teachers-as-staff, and the timetable.
4. **Operations** — the daily arrangement lifecycle: absences, arrangements, substitutions, weekly caps, ledger.
5. **Ingestion** — AI-produced interchange artefacts, validation, human review, provider metadata. Explicitly separate from the Canonical model (ADR-013 §1).
6. **Migration & Deployment** — v1 snapshots, shadow-mode telemetry, Cutover Verification Records, rollback windows.

### 1.2 Domain glossary (canonical terms)

- **Tenant** — the top-of-tree organisational owner (e.g. "KVS"). Every row in an operational table belongs to exactly one tenant, transitively.
- **OrgUnit** — a node in the flexible organisation tree (ADR-008). Region, cluster, school, wing — but the *type* is data, not schema.
- **School** — the OrgUnit whose type is designated as the isolation boundary for operational data. Not a distinct entity type.
- **AcademicSession** — a per-school time window bounded by a lifecycle (ADR-014). Sessions are per-school, not global.
- **Person** — a real human, uniquely identifiable within a tenant. May be a Teacher, an Administrator, both, or neither over time.
- **Identity** — an authenticated principal bound to a Person, capable of holding role assignments.
- **Teacher** — a Person acting in a teaching capacity within one or more schools during a session.
- **Section** / **Subject** / **Room** — academic structure primitives; scoped to school and session.
- **TimetablePeriod** — a recurring scheduled slot: (section, subject, teacher, room, day-of-week, period-number), scoped to a session.
- **Absence** — a declared teacher unavailability for a specific date and period range.
- **Arrangement** — the daily plan that resolves absences into substitutions for a given school-day.
- **Substitution** — a single assignment of a substitute teacher to a period vacated by an absence.
- **WeeklyCapLedger** — running per-teacher substitution counts for cap enforcement (ADR-004).
- **IngestionCandidate** — a versioned, temporary interchange record produced by AI, awaiting validation and human confirmation (ADR-013).
- **CutoverVerificationRecord** — the permanent audit artefact proving a school met shadow-mode pass criteria at cutover (ADR-015).

---

## 2. Entity–Relationship Diagram (logical)

```text
                       ┌──────────────┐
                       │   Tenant     │
                       └──────┬───────┘
                              │ 1
                              │ *
                       ┌──────▼───────┐        parent_id (self-ref, ADR-008)
                       │   OrgUnit    │◄──────────────────────┐
                       └──┬────────┬──┘                       │
                     1 *  │        │  1  *                    │
              ┌───────────▼──┐  ┌──▼──────────────┐           │
              │   Person     │  │ AcademicSession │───────────┘ (scoped_to_orgunit)
              └──┬───────────┘  └─────┬───────────┘
                 │ 1                  │ 1
                 │ *                  │ *
           ┌─────▼──────┐       ┌─────▼───────┐    ┌──────────┐    ┌──────┐
           │  Identity  │       │  Section    │    │ Subject  │    │ Room │
           └─────┬──────┘       └─────┬───────┘    └────┬─────┘    └──┬───┘
                 │ 1 *                │              *  │            * │
                 │            ┌───────▼──────────────────▼──────────────▼───┐
       ┌─────────▼─────────┐  │             TimetablePeriod                │
       │ RoleAssignment    │  │ (section, subject, teacher, room, dow, pn)│
       │ (identity, role,  │  └────────────────────┬─────────────────────┬─┘
       │  orgunit, session)│                       │ *                   │
       └───────────────────┘                       │                     │
                                                   │              Teacher (Person role)
                              ┌────────────────────▼───────────┐
                              │           Absence               │
                              └────────────────────┬───────────┘
                                                   │ *
                              ┌────────────────────▼───────────┐
                              │         Arrangement             │  (per school-day)
                              └────────────────────┬───────────┘
                                                   │ *
                              ┌────────────────────▼───────────┐
                              │        Substitution             │
                              └────────────────────┬───────────┘
                                                   │ writes
                              ┌────────────────────▼───────────┐
                              │     WeeklyCapLedger             │
                              └────────────────────────────────┘

  ┌─────────── Ingestion context (ADR-013, kept separate) ───────────┐
  │                                                                   │
  │   IngestionBatch ──1..*── IngestionCandidate ──*── FieldProvenance│
  │        │                        │                                 │
  │        │                        └── ValidationResult              │
  │        │                        └── HumanReview                   │
  │        └── ProviderInvocation (model, version, tokens)            │
  └───────────────────────────────────────────────────────────────────┘

  ┌─── Migration & Deployment (ADR-005/009/015) ───┐
  │                                                 │
  │  V1Snapshot ── ShadowRun ── ParityDivergence   │
  │       │            │                            │
  │       │            └── ShadowTelemetry          │
  │       │                                         │
  │       └── CutoverVerificationRecord             │
  │                    └── OperationalReadinessItem │
  │                    └── AdministratorSignoff     │
  └─────────────────────────────────────────────────┘

  ┌─── Cross-cutting: Audit & Break-glass (ADR-012) ───┐
  │                                                     │
  │  AuditEvent (append-only, tenant-scoped)            │
  │  BreakGlassEvent (operator, reason, correlation)    │
  └─────────────────────────────────────────────────────┘
```

---

## 3. Aggregate Boundaries

Aggregates are transactional consistency boundaries. Cross-aggregate references are **by key only**, never by object composition.

| Aggregate root | Contained entities | Rationale |
|----------------|--------------------|-----------|
| **Tenant** | (root only) | Isolation anchor. |
| **OrgUnit** | OrgUnitAttribute | Tree shape is one consistency boundary; attributes are attached, never independent. |
| **Person** | PersonContact, PersonEmployment | A person's own record is one consistency boundary. |
| **Identity** | RoleAssignment | Authentication subject + its scoped roles change together. |
| **AcademicSession** | SessionLifecycleEvent, RolloverPlan | Lifecycle transitions are atomic with the session (ADR-014). |
| **Timetable** | TimetablePeriod, TimetableVersion | A timetable is versioned as a whole; individual periods change through a new version. |
| **Arrangement** | Substitution, ArrangementNote | A day's arrangement is one consistency boundary; substitutions inside it must agree. |
| **WeeklyCapLedger** | LedgerEntry | Cap counts and their entries move together to preserve the invariant. |
| **IngestionCandidate** | FieldProvenance, ValidationResult, HumanReview | A candidate is reviewed as a unit; provenance is inseparable from the field. |
| **CutoverVerificationRecord** | OperationalReadinessItem, AdministratorSignoff, MetricSnapshot | The record is an immutable bundle proving cutover was earned (ADR-015 §10). |
| **AuditEvent** | (root only, append-only) | Never mutated after write. |

**Not aggregates:** Section, Subject, Room, Teacher — these are entities inside the Academic Structure context, referenced by key from Timetable and Operations, but they are simple enough that they do not require a dedicated aggregate boundary. They are owned by the school (OrgUnit) and scoped by session.

---

## 4. Entity Definitions

Types below are logical: `Id` (opaque identifier), `TenantId`, `OrgUnitId`, `SessionId`, `Text`, `Enum<…>`, `Timestamp`, `Date`, `Int`, `Decimal`, `Json`, `Bool`. Physical types are decided in the next phase.

### 4.1 Tenancy & Organisation

**Tenant**
- `id: TenantId` (PK)
- `name: Text`
- `status: Enum<active, suspended, archived>`
- `created_at, updated_at: Timestamp`

**OrgUnit** (ADR-008: no hardcoded levels)
- `id: OrgUnitId` (PK)
- `tenant_id: TenantId` (FK → Tenant)
- `parent_id: OrgUnitId?` (FK → OrgUnit, nullable at root)
- `type_code: Text` — value referencing a `OrgUnitType` catalog row; **not** an enum in schema
- `display_name: Text`
- `external_code: Text?` — school code as free text; no format assumed
- `is_isolation_boundary: Bool` — true for the node type designated as "school" per tenant policy
- `attributes: Json` — extensible; validated at application layer against tenant-defined schema
- `created_at, updated_at: Timestamp`

**OrgUnitType** (catalog, tenant-scoped)
- `tenant_id, code: (PK)`
- `display_name, description: Text`
- `allowed_parent_codes: [Text]`

### 4.2 Identity & Access

**Person**
- `id: PersonId` (PK)
- `tenant_id: TenantId`
- `full_name, preferred_name: Text`
- `primary_email: Text?`
- `status: Enum<active, inactive>`
- Alternate key: `(tenant_id, primary_email)` unique when not null.

**Identity** (bound to auth subject)
- `id: IdentityId` (PK)
- `tenant_id: TenantId`
- `person_id: PersonId` (FK → Person)
- `auth_subject: Text` — external auth id (opaque)
- `status: Enum<active, disabled>`
- Alternate key: `(tenant_id, auth_subject)` unique.

**Role** (catalog)
- `code: Text` (PK) — e.g. `primary_administrator`, `school_administrator`, `teacher`, `platform_operator`
- `description: Text`
- `is_platform: Bool` — platform-level roles bypass tenant scoping only when combined with break-glass (ADR-012 §2)

**RoleAssignment** (ADR-011)
- `id: Id` (PK)
- `identity_id: IdentityId`
- `role_code: Text` (FK → Role)
- `scope_orgunit_id: OrgUnitId?` — the subtree the role applies to
- `scope_session_id: SessionId?` — optional, for session-bounded roles
- `granted_by_identity_id: IdentityId`
- `granted_at, revoked_at: Timestamp?`
- Alternate key: unique on `(identity_id, role_code, scope_orgunit_id, scope_session_id)` where `revoked_at is null`.

### 4.3 Academic Structure

**AcademicSession** (ADR-014)
- `id: SessionId` (PK)
- `tenant_id, orgunit_id` (school scope)
- `label: Text` — e.g. "2026–27"
- `state: Enum<draft, active, closing, archived>`
- `calendar: Json` — flexible per ADR-014 §5
- `previous_session_id: SessionId?` — rollover source
- `rollover_finalised_at: Timestamp?` — until set, rollback window (ADR-014 §1) is open
- `last_rollover_started_at, last_rollover_completed_at: Timestamp?`
- Alternate key: unique on `(orgunit_id, label)`.

**Section**, **Subject**, **Room**
- `id` PK; `tenant_id, orgunit_id, session_id` mandatory; `name, code` fields.
- Alternate keys per school+session on `code`.

**TimetableVersion**
- `id, tenant_id, orgunit_id, session_id, version_no: Int, effective_from, effective_to, status: Enum<draft, active, superseded>`

**TimetablePeriod**
- `id, tenant_id, orgunit_id, session_id, timetable_version_id`
- `section_id, subject_id, teacher_person_id, room_id`
- `day_of_week: Int (1..7)`, `period_no: Int`
- Alternate key: `(timetable_version_id, section_id, day_of_week, period_no)` unique — a section cannot be double-booked in a period.

### 4.4 Operations

**Absence**
- `id, tenant_id, orgunit_id, session_id`
- `teacher_person_id, date: Date, from_period, to_period: Int, reason_code: Text, created_by_identity_id`

**Arrangement** (ADR-003 draft/publish preserved)
- `id, tenant_id, orgunit_id, session_id, date: Date`
- `status: Enum<draft, published, superseded>`
- `published_at: Timestamp?, published_by_identity_id: IdentityId?`
- Alternate key: unique on `(orgunit_id, date, status = published)` — only one published arrangement per school-day.

**Substitution**
- `id, arrangement_id, absence_id, period_no: Int`
- `substitute_person_id: PersonId`
- `rule_applied_code: Text` — traces which engine rule made the decision (PGT gate, weekly cap, accessibility, etc.)
- `notes: Text?`

**WeeklyCapLedger / LedgerEntry** (ADR-004)
- `LedgerEntry: id, tenant_id, orgunit_id, session_id, teacher_person_id, iso_year, iso_week, count: Int, last_updated_at`
- Alternate key: unique on `(orgunit_id, session_id, teacher_person_id, iso_year, iso_week)`.

### 4.5 Ingestion (ADR-013 — interchange, not canonical)

**IngestionBatch**
- `id, tenant_id, orgunit_id, session_id, source_kind: Enum<sheet, doc, api, manual>, source_ref: Text, submitted_by_identity_id, submitted_at`

**ProviderInvocation**
- `id, batch_id, provider_code: Text, model_id: Text, prompt_version: Text, invoked_at, duration_ms: Int, token_usage: Json`

**IngestionCandidate** (temporary, ADR-013 §1)
- `id, batch_id, candidate_schema_version: Text` — explicit; unsupported versions rejected (ADR-013 §6)
- `target_entity_kind: Enum<timetable_period, teacher, section, subject, room, ...>`
- `payload: Json` — the proposed structured content
- `status: Enum<pending_validation, validated, rejected_by_validation, pending_review, accepted, rejected_by_reviewer, superseded>`
- `promoted_canonical_id: Id?` — set only after acceptance and promotion by the deterministic core

**FieldProvenance**
- `id, candidate_id, field_path: Text, source_locator: Text, confidence: Decimal(0..1)`
- Confidence is **informational only** (ADR-013 §2). No workflow keys off it.

**ValidationResult** (ADR-013 §3 — deterministic gate)
- `id, candidate_id, check_code: Text, severity: Enum<info, warning, error>, message: Text, detected_at`

**HumanReview**
- `id, candidate_id, reviewer_identity_id, decision: Enum<accept, reject, edit>, edits: Json?, reviewed_at`

### 4.6 Migration & Deployment (ADR-005 / 009 / 015)

**V1Snapshot**
- `id, tenant_id, orgunit_id, taken_at, storage_ref: Text, checksum: Text, frozen: Bool`

**ShadowRun**
- `id, tenant_id, orgunit_id, session_id, started_at, ended_at?, status: Enum<active, ended, escalated>`

**ParityDivergence**
- `id, shadow_run_id, date: Date, absence_id?, category: Enum<v2_bug, v1_bug_v2_avoids, legitimate_ambiguity>, v1_decision: Json, v2_decision: Json, triaged_by_identity_id?, triage_notes: Text?`

**ShadowTelemetry** (ADR-015 §8)
- `id, shadow_run_id, metric_code: Enum<ingestion_latency_ms, arrangement_gen_ms, validation_failures, human_corrections, error_count, ...>, observed_at, value: Decimal, dimensions: Json`

**CutoverVerificationRecord** (ADR-015 §10, permanent, immutable)
- `id, tenant_id, orgunit_id, session_id, shadow_run_id`
- `shadow_started_at, shadow_ended_at: Timestamp`
- `ingestion_accuracy_pct, parity_divergence_summary: Json, isolation_test_result: Json, telemetry_summary: Json`
- `administrator_signoff_id: Id, system_version: Text, cutover_at: Timestamp, operator_identity_id: IdentityId`
- `observation_window_ends_at: Timestamp` (ADR-015 §11)

**OperationalReadinessItem** (ADR-015 §7)
- `id, cutover_record_id, item_code: Enum<admin_training, docs_linked, recovery_procedures, monitoring_operational, contacts_confirmed, ...>, satisfied_at, evidence_ref: Text`

**AdministratorSignoff**
- `id, cutover_record_id, administrator_identity_id, signed_at, statement: Text`

### 4.7 Cross-cutting

**AuditEvent** (append-only)
- `id, tenant_id, occurred_at, actor_identity_id?, actor_kind: Enum<user, system, break_glass>, action_code: Text, entity_kind, entity_id, before: Json?, after: Json?, correlation_id: Text`

**BreakGlassEvent** (ADR-012 §2)
- `id, operator_identity_id, target_tenant_id, target_orgunit_id?, reason: Text, operation_code: Text, correlation_id: Text, started_at, ended_at?`

---

## 5. Primary and Alternate Keys

**Primary keys.** Every entity uses an opaque, non-sequential surrogate identifier as its primary key. Business identifiers (school codes, email addresses, session labels) are never primary keys — they change, they collide across tenants, and they leak information. Surrogate IDs are also required for stable references from Ingestion → Canonical after promotion.

**Alternate (business) keys** are declared explicitly per entity as uniqueness constraints. They are always scoped by tenant, and where applicable by OrgUnit and Session, to avoid cross-tenant collisions. Notable alternate keys:

- `OrgUnit(tenant_id, parent_id, display_name)` — no two siblings with the same name.
- `Person(tenant_id, primary_email)` — when email present.
- `Identity(tenant_id, auth_subject)` — one identity per external auth subject per tenant.
- `AcademicSession(orgunit_id, label)`.
- `TimetablePeriod(timetable_version_id, section_id, day_of_week, period_no)`.
- `Arrangement(orgunit_id, date)` where `status = published`.
- `LedgerEntry(orgunit_id, session_id, teacher_person_id, iso_year, iso_week)`.
- `CutoverVerificationRecord(orgunit_id, session_id)` — one canonical record per (school, session).

---

## 6. Relationships

All relationships are captured by foreign key. The relationship catalog:

| From | To | Cardinality | Delete behaviour | Notes |
|------|----|-------------|------------------|-------|
| OrgUnit | Tenant | *:1 | restrict | tenant deletion is out-of-band. |
| OrgUnit | OrgUnit (parent) | *:1 | restrict | ADR-008 tree; no cycles enforced at write. |
| Person | Tenant | *:1 | restrict | |
| Identity | Person | *:1 | restrict | a Person may have 0..n Identities. |
| RoleAssignment | Identity | *:1 | cascade | assignments die with the identity. |
| RoleAssignment | OrgUnit | *:1 | restrict | scope must exist. |
| RoleAssignment | AcademicSession | *:1 nullable | restrict | |
| AcademicSession | OrgUnit | *:1 | restrict | per-school. |
| Section / Subject / Room | AcademicSession | *:1 | restrict | session-scoped. |
| TimetableVersion | AcademicSession | *:1 | restrict | |
| TimetablePeriod | TimetableVersion | *:1 | cascade | |
| TimetablePeriod | Section / Subject / Room / Person (teacher) | *:1 | restrict | |
| Absence | Person (teacher) / AcademicSession | *:1 | restrict | |
| Arrangement | AcademicSession | *:1 | restrict | |
| Substitution | Arrangement | *:1 | cascade | |
| Substitution | Absence / Person (substitute) | *:1 | restrict | |
| LedgerEntry | AcademicSession / Person | *:1 | restrict | |
| IngestionCandidate | IngestionBatch | *:1 | cascade | |
| FieldProvenance / ValidationResult / HumanReview | IngestionCandidate | *:1 | cascade | |
| ProviderInvocation | IngestionBatch | *:1 | cascade | |
| ParityDivergence / ShadowTelemetry | ShadowRun | *:1 | cascade | |
| CutoverVerificationRecord | AcademicSession / OrgUnit / ShadowRun | *:1 | restrict | permanent artefact. |
| OperationalReadinessItem / AdministratorSignoff | CutoverVerificationRecord | *:1 | restrict | immutable bundle. |
| AuditEvent | — | none (denormalised keys only) | never delete | append-only. |
| BreakGlassEvent | Identity (operator) / Tenant / OrgUnit | *:1 | restrict | audit permanent. |

**Cross-context rule (ADR-007, ADR-013).** No foreign key crosses from **Canonical** (Academic Structure / Operations) *into* **Ingestion**. Promotion is one-way: the Canonical entity may record `originating_candidate_id` as a denormalised reference for traceability, but the Canonical model does not depend on Ingestion tables for its integrity.

---

## 7. Foreign Keys and the Tenant/Session Discipline

Every operational table carries **three mandatory scoping columns**, denormalised, and enforced:

1. `tenant_id` — always.
2. `orgunit_id` — for anything school-scoped (which is nearly everything operational).
3. `session_id` — for anything session-scoped (ADR-014: mandatory join key).

Denormalisation is deliberate. It (a) makes RLS predicates fast and local, (b) prevents "orphaned by transitivity" bugs where a child row leaks because its parent's tenancy column was joined incorrectly, and (c) allows the resolver (ADR-012 §5) to remain small and deterministic.

**Consistency triggers** enforce that a child row's `(tenant_id, orgunit_id, session_id)` matches its parents'. This is validation logic (not a CHECK) because it references other rows.

**The resolver.** A single security-definer function computes the calling identity's effective (tenant, orgunit_scope_set, session_scope_set, role_set). Every isolation policy calls this resolver. The resolver is:

- Deterministic (pure over its inputs).
- Small (single-purpose).
- Indexed against RoleAssignment.
- Continuously monitored (ADR-012 §5).

---

## 8. Constraints

**Structural constraints (schema-enforced):**

- Every operational row has non-null `tenant_id` and, where applicable, `orgunit_id` and `session_id`.
- Alternate keys are unique as listed in §5.
- Enum-typed columns reject unknown values.
- Timestamps are stored in UTC.
- Confidence values in `FieldProvenance` are within `[0, 1]`.
- `Substitution.substitute_person_id ≠ Absence.teacher_person_id` (a teacher does not substitute for themselves).

**Behavioural constraints (validation-trigger enforced, not CHECK):**

- `Arrangement.published_at` set implies `status = published` and `published_by_identity_id` set.
- `AcademicSession.state` transitions follow the state machine: `draft → active → closing → archived`, never backwards, with `rollover_finalised_at` gating irrevocability (ADR-014 §1).
- Archived session data is logically immutable; write attempts against archived-session data are rejected, with corrections routed to supplemental records (ADR-014 §3).
- `CutoverVerificationRecord` and its children are insert-only after creation.
- `AuditEvent` and `BreakGlassEvent` are insert-only.
- `IngestionCandidate` cannot enter `pending_review` unless it has at least one `ValidationResult` with severity `error` count = 0 (ADR-013 §3).

**Business-rule constraints (engine-enforced, not schema):**

- Weekly caps (ADR-004) — enforced by the arrangement engine and reflected in LedgerEntry.
- PGT-gate, accessibility, Saturday CCA pool, XI C / XII A fallbacks — engine rules per the arrangement engine memory. The database stores the *result* (with `rule_applied_code`) and the *inputs*; it does not enforce the rule.

---

## 9. Multi-Tenant Strategy (ADR-012)

- **Model:** Shared schema, shared tables, row-level isolation. No per-tenant schemas, no per-tenant databases.
- **Enforcement layers (defense in depth, ADR-012 §1):**
  1. **Database RLS** — primary, non-negotiable, on every operational table.
  2. **Service-layer authorization** — secondary, validates operation intent before hitting the DB.
  3. **Application-level scoping** — tertiary, ensures no query is issued without a tenant context.
- **Tenant context propagation (ADR-012 §3):** every request, background job, scheduled task, RPC, and future integration carries an explicit tenant (and where applicable OrgUnit and Session) context. No component infers tenancy from unrelated data.
- **No privileged bypass (ADR-012 §6):** internal services follow the same contract. Cross-tenant operations require an active BreakGlassEvent.
- **Break-glass audit (ADR-012 §2):** every cross-tenant read or write records operator identity, timestamp, target tenant(s), reason, operation performed, and correlation id, and is written to `BreakGlassEvent` and `AuditEvent`.
- **Isolation testing (ADR-012 §4):** the design commits to a test surface covering unauthorized reads/writes/updates/deletes, cross-tenant FK scenarios, privilege escalation attempts, resolver failures, and anonymous access. Test coverage is a physical-phase deliverable; the logical design guarantees the design is testable at that level.

---

## 10. Session Strategy (ADR-014)

- Sessions are **per-school**, keyed by `(orgunit_id, label)`.
- `session_id` is a **mandatory join key** on all operational data. Even data that "feels timeless" (rooms, subjects) is session-scoped because school realities change year-over-year.
- **Lifecycle states:** `draft → active → closing → archived`.
- **Rollover:** admin-triggered; requires pre-flight health validation (ADR-014 §2): active timetable exists, required teacher assignments present, mandatory configuration complete, no unresolved critical validation errors.
- **Rollback window:** between rollover completion and `rollover_finalised_at`, rollback is permitted with audit. After finalisation, rollback is a Sev-1 recovery only (ADR-014 §1).
- **Immutability of archived sessions:** enforced by validation trigger (§8). Corrections take the form of supplemental records referencing the archived session, never in-place edits (ADR-014 §3).
- **Independence from timetable (ADR-014 §4):** AcademicSession is a general-purpose temporal aggregate. Future capabilities (exams, attendance, assessments, reporting) will attach by `session_id` without redesign.
- **Operational visibility (ADR-014 §6):** for each school, the current active session, pending draft, closing session, rollover progress, and last rollover timestamp are all first-class queryable state.

---

## 11. Permission Relationships (ADR-011)

- Roles are catalog-defined (`Role.code`), never inlined into other tables.
- **RoleAssignment** binds an Identity to a Role at a specified **scope**: an OrgUnit subtree, optionally further narrowed to a session.
- Effective permission of an Identity on an entity = union over all active RoleAssignments where the entity's `orgunit_id` is within the assignment's scope subtree and, if the assignment is session-scoped, the entity's `session_id` matches.
- **Primary Administrator** (per project memory) is a first-class role at the tenant-root OrgUnit; it is never inferred and never stored on a profile.
- **Platform Operator** is the only role that can trigger a BreakGlassEvent; even then, the operation is audit-visible per §9.
- **Roles are never stored on Person or Identity directly**, per user-roles security discipline. `RoleAssignment` is the single source of truth.

---

## 12. Audit Model

- **`AuditEvent`** — append-only, tenant-scoped, records: actor identity (or system), action code, entity kind + id, before/after snapshots for mutating actions, correlation id.
- **Correlation id** — every incoming request, job, or ingestion run generates one; all writes emitted during that unit of work share it. This makes `AuditEvent`, `BreakGlassEvent`, `ShadowTelemetry`, and `ValidationResult` join-able across the system without ambiguity.
- **What is audited:** every write to Canonical entities; every RoleAssignment change; every BreakGlassEvent; every AcademicSession lifecycle transition; every cutover event; every HumanReview decision.
- **What is not audited (by design, to keep volume tractable):** reads (except break-glass reads, which are audited via `BreakGlassEvent`); telemetry writes (they *are* the audit for shadow mode); AuditEvent itself.
- **Retention:** for the life of the tenant. Compaction/archival strategy is a physical-phase decision.

---

## 13. Storage Model

- **Relational store** for all entities in §4.
- **Object storage** for large binary artefacts referenced by rows: v1 snapshots, ingestion source files (spreadsheets, docs), export bundles, cutover evidence attachments. Entities hold a `storage_ref` and a `checksum`; the bytes live outside the relational store per ADR-010.
- **No secondary datastore** (no separate search cluster, no NoSQL, no queue-as-storage) at this phase. If future workloads require one, that is a new ADR, not a schema change.
- **JSON columns** are used deliberately and narrowly: `OrgUnit.attributes` (extensible per ADR-008), `IngestionCandidate.payload` (interchange), `AcademicSession.calendar` (flexibility per ADR-014 §5), `AuditEvent.before/after`, `ShadowTelemetry.dimensions`. JSON is never used to smuggle domain relationships around foreign keys.

---

## 14. Indexing Strategy

Physical index definitions are deferred to the next phase. The logical design commits to the following index *intents*:

1. **Every foreign key is indexed on the child side.** Non-negotiable.
2. **Every `(tenant_id, ...)` predicate used by RLS or the resolver is covered.** The resolver's read path is a hot path (ADR-012 §5).
3. **Session-scoped queries** use a composite `(orgunit_id, session_id, ...)` index where the "..." is the entity's natural access pattern (e.g. `date` for Arrangement, `(day_of_week, period_no)` for TimetablePeriod).
4. **RoleAssignment** carries a covering index for `(identity_id, revoked_at is null)` — the resolver's primary lookup.
5. **Alternate keys** listed in §5 are enforced by unique indexes.
6. **AuditEvent** is indexed by `(tenant_id, occurred_at)` and by `correlation_id`.
7. **IngestionCandidate** is indexed by `(batch_id, status)` and by `(status, updated_at)` for the review queue.
8. **CutoverVerificationRecord** is indexed by `(orgunit_id, session_id)` — one canonical record per pair.

No index is added speculatively. Physical phase will add indexes only in response to demonstrated query patterns, per ADR-010's "boring" posture.

---

## 15. Naming Conventions

- **Tables:** `snake_case`, singular nouns (`person`, `arrangement`, `ingestion_candidate`). Context prefixes are avoided; the context is expressed by the aggregate, not by table name gymnastics.
- **Columns:** `snake_case`, no abbreviations except `id`, `pct`, `ms`.
- **Foreign keys:** `<referenced_entity>_id`. Where two FKs point to the same entity in different roles, prefix with the role: `teacher_person_id`, `substitute_person_id`, `granted_by_identity_id`.
- **Booleans:** `is_*` or `has_*`.
- **Timestamps:** `*_at` (UTC). Dates: `*_date` or bare noun (`date`).
- **Enums:** `*_code` for open catalogs (extensible via catalog table), `*_status` / `*_state` for closed, schema-enforced enumerations.
- **JSON columns:** plural noun describing content (`attributes`, `dimensions`, `payload`, `edits`).
- **Constraints:** `<table>_<column(s)>_<kind>` — e.g. `person_tenant_email_unique`, `arrangement_status_valid_ck` (validation trigger name).
- **Aggregates never leak into names.** No `agg_arrangement`. No `ingestion_candidate_aggregate`.

---

## 16. Migration Strategy from v1

Per ADR-005 (side-by-side, school-scoped, v1 frozen) and ADR-009 (phased pilot). This is a **logical** migration plan — the physical ETL is defined in Phase 3.

1. **v1 is not migrated wholesale.** No global v1 → v2 data pump exists.
2. **Per-school onboarding.** For each pilot school:
   1. A `Tenant` and `OrgUnit` tree are created in v2 (or extended if the tenant already exists).
   2. An initial `AcademicSession` in state `draft` is created for the school.
   3. Ingestion runs pull the school's timetable and roster into `IngestionBatch → IngestionCandidate`. Deterministic validation and human review promote them into Canonical entities under the draft session.
   4. The session moves to `active`. A `ShadowRun` starts.
   5. Shadow mode runs per ADR-015 until pass criteria + operational readiness are satisfied.
   6. A `CutoverVerificationRecord` is created; the school's v1 data is snapshotted (`V1Snapshot.frozen = true`); v2 becomes the source of truth for that school.
   7. The post-cutover observation window runs.
3. **v1 snapshots** are retained in object storage indefinitely. `V1Snapshot` rows are the only link between v2 and v1 data; there are no cross-database foreign keys.
4. **Field-level mapping** from v1 → v2 Canonical is documented per entity in the physical-phase migration document, not here. The important logical property is that mapping happens through Ingestion, so it inherits validation, provenance, and human review — no silent v1 → v2 field copies.
5. **Rollback path:** restoring a school from `V1Snapshot` is a Sev-1 recovery, not a routine operation (ADR-005, ADR-015 §5).

---

## 17. Data Integrity Rules

Beyond the constraints in §8, the design commits to the following invariants, enforced by triggers or engine logic as noted:

1. **Tenancy invariant.** No row exists in an operational table without a valid `tenant_id`. No cross-tenant foreign key. (Trigger.)
2. **Session invariant.** No operational row references entities from a different session. (Trigger.)
3. **Publication invariant.** At most one `Arrangement` per `(orgunit_id, date)` in status `published`. (Unique constraint + trigger for status transitions.)
4. **Substitution self-reference invariant.** A substitution's substitute is not the absent teacher. (Trigger.)
5. **Cap invariant.** LedgerEntry counts equal the count of published substitutions for that teacher/week. (Reconciled by engine; drift detected by scheduled integrity check.)
6. **Immutability invariants.** Archived-session data, `AuditEvent`, `BreakGlassEvent`, `CutoverVerificationRecord` and its children, and frozen `V1Snapshot` rows are logically immutable. Attempted UPDATE/DELETE is rejected. (Trigger.)
7. **Promotion invariant.** A Canonical entity created by promotion carries the originating `candidate_id` for traceability. The candidate's `status` moves to `accepted` and its `promoted_canonical_id` is set. Both writes occur in the same transaction. (Transaction discipline + trigger.)
8. **Version invariant.** An `IngestionCandidate` with an unsupported `candidate_schema_version` is rejected at insert (ADR-013 §6). (Trigger against a supported-versions catalog.)
9. **Confidence non-influence invariant.** No column derived from confidence exists on Canonical entities. Confidence lives only in `FieldProvenance`. (Design-time invariant.)

---

## 18. Performance Considerations

- **Resolver latency dominates read cost.** Every RLS check calls it. The design keeps the resolver's inputs small (identity id + tenant context) and its lookup path indexed. Physical phase must include continuous latency monitoring per ADR-012 §5.
- **Hot tables:** `RoleAssignment` (resolver), `TimetablePeriod` (arrangement generation), `Absence` and `Arrangement` (daily operations), `LedgerEntry` (cap checks), `AuditEvent` (write-heavy).
- **Write amplification:** each Canonical write emits an AuditEvent; each shadow-mode run emits telemetry rows. Volume budget must be estimated in the physical phase; partitioning strategies for `AuditEvent` and `ShadowTelemetry` are deferred but anticipated.
- **JSON columns are not query-optimised.** Predicates on `OrgUnit.attributes` or `IngestionCandidate.payload` are read-time only; if a field becomes hot, it is promoted to a real column via migration.
- **Denormalised scoping columns** (`tenant_id`, `orgunit_id`, `session_id`) trade write cost for read cost. This is the right trade in a read-heavy, RLS-gated system.
- **No premature partitioning.** Boring infrastructure (ADR-010). Partitioning is added when a specific table demonstrates growth pressure.

---

## 19. Security Considerations

- **RLS on every operational table**, backed by the resolver. Non-negotiable (ADR-012).
- **GRANTs are explicit and minimal** — anon receives no grants on operational tables; authenticated is scoped by RLS; service_role is used only by trusted backend code.
- **Roles table is separate.** Roles live in `Role` catalog and `RoleAssignment`. Never on `Person` or `Identity`.
- **Break-glass is auditable and rare.** Every cross-tenant operation goes through `BreakGlassEvent` and is joined to `AuditEvent` via correlation id.
- **PII surface is minimised.** `Person` holds the smallest set of contact fields needed. Sensitive extensions live in narrower entities, added only when a feature requires them.
- **No secrets in the database.** Auth subjects, external identifiers, and object storage refs are opaque; nothing joinable back to a credential.
- **Ingestion inputs are untrusted.** `IngestionCandidate.payload` is validated deterministically (§4.5) before it ever reaches Canonical.
- **Test surface commitment.** Isolation tests (ADR-012 §4) cover the full unauthorized-CRUD matrix, cross-tenant FK scenarios, privilege escalation, resolver failures, and anonymous access. The logical model is designed so those tests can be written mechanically per table.

---

## 20. Risks and Assumptions

**Risks**

| Risk | Impact | Mitigation |
|------|--------|------------|
| Resolver becomes a hot spot as tenants scale | High latency across all reads | Keep resolver small; monitor from day one (ADR-012 §5); add caching only with evidence. |
| Session-scope denormalisation drift (child's `session_id` disagrees with parent) | Silent leak between sessions | Consistency triggers on write; scheduled integrity check. |
| JSON columns become de facto schema | Loss of integrity, unindexable queries | Reserved for enumerated use cases only (§13); promotion to real columns is the norm when a field becomes hot. |
| AuditEvent volume growth outpaces retention plan | Storage cost, query slowdown | Physical-phase partitioning + retention policy; no correction to logical design needed. |
| v1 snapshot dependency for Sev-1 recovery | Recovery hard-blocks on snapshot integrity | Checksums on `V1Snapshot`; periodic restore drills documented in Phase 3. |
| Ingestion schema-version proliferation | Boundary layer churn | Explicit supported-versions catalog; unsupported versions rejected at insert (ADR-013 §6). |
| Cutover Verification Record inflation (long-tail evidence) | Storage growth | Bounded schema for OperationalReadinessItem; large evidence lives in object storage via `evidence_ref`. |

**Assumptions**

1. Tenant count grows to hundreds, not millions, in the lifetime of this design. If that changes, partitioning-by-tenant becomes a first-class concern.
2. Per-school data volumes are moderate: hundreds of teachers, thousands of periods per session. If a school exceeds that materially, TimetablePeriod indexing is revisited.
3. Object storage is available and durable (ADR-010) — v1 snapshots and ingestion source files rely on it.
4. The auth subject (`Identity.auth_subject`) is stable per person per tenant. If auth providers rotate subject ids, an identity-linking table is introduced (new ADR).
5. Confidence scores from AI providers are comparable enough within a version to drive review-effort prioritisation. If they are not, only the *ranking* use of confidence is affected; no schema change.
6. The pilot cohort is small enough that per-school onboarding as described in §16 is operationally feasible without automation. Automation is a later concern.

---

## 21. Soft Delete and Immutability Policy (amendment 1)

Every entity in §4 is classified into exactly one deletion mode. The mode is a property of the logical design and does not change without an ADR.

**Logical deletion (soft delete)** — the row remains, an `is_active` (or equivalent lifecycle state) flag is set to false, and the row is excluded from operational queries but retained for referential integrity and historical reporting. No physical delete. Applies to:

- `Person`, `Identity`
- `Room`, `Subject`, `Section`, `ClassGroup`
- `OrgUnit` (deactivation only; tree structure preserved)
- `RoleAssignment` (revocation = end-dating, never physical delete)
- `TeacherProfile`, `TeacherConstraint`
- `TimetableVersion` when superseded (marked inactive, never deleted)

**Immutable (append-only, no delete, no update after finalisation)** — the row is a historical fact and cannot be logically or physically removed:

- `AuditEvent`, `OperatorAccessAudit`
- `Arrangement` and `ArrangementLine` once published
- `SubstitutionLedger` entries
- `AcademicSession` once archived (§10, ADR-014 amendment 3)
- `TimetablePeriod` rows belonging to a published `TimetableVersion`
- `IngestionCandidate` (accepted, rejected, or superseded — retained per ADR-013)
- `ShadowTelemetry`, `CutoverVerificationRecord`, `OperationalReadinessItem`
- `V1Snapshot`

**Hard delete (physical removal) permitted** — only for transient, pre-commit working state that has never been operationally relied upon:

- `ArrangementDraft` in `discarded` state (after a retention window)
- `IngestionCandidate` in `draft` state that never reached validation
- Session/temporary artefacts explicitly marked as such in §13

Rule: **no operational or historical record ever loses referential integrity to a soft-deleted parent.** Foreign-key targets must remain resolvable; child rows continue to reference the deactivated parent for the full retention window. Uniqueness constraints on soft-deletable entities (e.g. `Room.code` within an OrgUnit) apply to active rows only; reuse of a code after deactivation is a physical-phase decision, not a logical one.

---

## 22. Master Data Versioning (amendment 2)

Relatively static master data — `Subject`, `Room`, `Section`, `ClassGroup`, and mutable `OrgUnit` attributes (name, address, contact metadata) — must support **point-in-time reproducibility**. A report generated for AcademicSession 2026–27 must always render the master-data values as they were during that session, regardless of later edits.

Two logical mechanisms, applied per entity:

1. **Session-scoped snapshotting.** Entities that are naturally session-bound (`Section`, `ClassGroup`, `TimetableVersion`) already carry `session_id` and are effectively versioned by session. Edits within an active session are in-place; once the session archives, the rows are frozen (§21).
2. **Effective-dated attributes.** Entities that are cross-session (`Subject`, `Room`, `OrgUnit` attributes) carry an effective-from / effective-to interval on the *attributes that participate in historical reporting*. The identifier is stable; the descriptive attributes are versioned. Operational queries read the currently-effective row; historical queries read the row effective at the report's reference date.

The logical model does not prescribe the physical representation (temporal table, history table, SCD-2, or attribute-level history). The requirement is only that:

- Every session's data is reproducible against the master data as it stood during that session.
- Corrections to master data (typo in a room name, subject code cleanup) do not silently rewrite historical reports.
- Master-data edits that would change historical meaning (renaming a subject to refer to a different discipline) are modelled as a new entity + deactivation of the old, not as an in-place update.

Catalog entities (§24) follow the same rule with stricter change control.

---

## 23. Identifier Strategy (amendment 3)

All identifiers in the logical model are **opaque and implementation-independent**. Clients, integrations, ingestion candidates, audit consumers, and future APIs must never infer meaning from an identifier's shape, encoding, ordering, or value.

Rules:

- Identifiers are surrogates. They carry no domain semantics (no school code embedded, no session year prefix, no role hint, no ordering signal).
- Ordering by identifier is not a valid substitute for ordering by a domain timestamp or sequence.
- Identifier format may change in future physical revisions (e.g. UUID → ULID, or opaque token) without affecting the logical contract.
- Human-facing identifiers (school code, room code, subject code) are **separate attributes** on the entity — never the primary identifier. They may be edited (subject to §22) without cascading identifier changes.
- External systems referencing our data must persist the opaque identifier, not the human-facing code.

This preserves the freedom to change physical identifier strategy, partitioning, or replication topology later without breaking clients.

---

## 24. Catalog Governance (amendment 4)

Catalog entities are the small, enumerated, mostly-static reference sets that other entities depend on for correctness. In this design they are: `Role`, `OrgUnitType`, `ReasonCode`, `RuleAppliedCode`, and the enumerations backing `SessionState`, `IngestionCandidateStatus`, `ArrangementStatus`, and `TimetableVersionState`.

Governance rules apply uniformly:

- **Ownership.** Every catalog entity has a single named owner (engineering role, not an individual). The owner is recorded in the physical-phase documentation. No ad-hoc additions.
- **Lifecycle.** Catalog entries have three states: `active`, `deprecated`, `retired`. Deprecated entries are still accepted on read but rejected on new writes. Retired entries are read-only and appear only in historical rows.
- **Change control.** Adding, deprecating, or retiring a catalog entry is a versioned migration reviewed against the ADR set. Renaming an entry's semantic meaning is forbidden — introduce a new entry and deprecate the old one (mirrors §22).
- **Referential integrity.** Historical rows referencing a retired catalog entry remain valid and continue to resolve; the entry's row is not deleted.
- **Localisation and labels.** Display labels are separate from the stable code. Label edits do not require deprecation; code changes are forbidden.
- **Scope.** Catalog entities are platform-scoped, not tenant-scoped. Tenants do not extend or override catalog contents; per-tenant customisation, if ever required, is a new ADR.

This applies the same discipline to catalogs that §22 applies to master data, with tighter change control because catalogs shape enforcement rules across every tenant.

---

## 25. Event Ordering (amendment 5)

`AuditEvent`, `OperatorAccessAudit`, lifecycle events on `AcademicSession`, and every event-like record in the model carry a timestamp **and** a correlation identifier. The logical design states explicitly:

- **Timestamps alone are not sufficient** for deterministic reconstruction of concurrent operations. Two events sharing a millisecond timestamp (or written under clock skew across nodes) cannot be ordered by timestamp alone.
- **Every event record carries a monotonic per-stream sequence** in addition to its wall-clock timestamp. The stream is defined per event category (e.g. per-tenant audit stream, per-session lifecycle stream). Within a stream, sequence number is the authoritative order; timestamp is informational.
- **Correlation identifiers** group events belonging to the same logical request or operation. Reconstruction of a single operation uses correlation id; reconstruction of a stream's history uses sequence.
- **Cross-stream ordering is not guaranteed** by the logical model. If a use case requires it (e.g. reconciling a tenant audit event with a platform operator audit event), the reconciliation is performed by correlation id, not by timestamp comparison.

The physical phase chooses the sequence mechanism (monotonic column, logical clock, or database-provided ordering primitive) but must satisfy this contract.

---

## 26. Data Quality Metrics (amendment 6)

The logical model reserves a conceptual surface for long-term data-quality reporting, without adding it to the transactional path. The intent is that operational analytics (ingestion accuracy trends, validation failure rates, reviewer workload, correction rates over time) can be built from data the transactional model already produces, plus a small, deliberately-separate set of metric records.

Conceptual entities (physical realisation deferred to Phase 3, or to a separate analytics store if warranted):

- **IngestionQualityMetric** — periodic aggregation over `IngestionCandidate` outcomes: per school, per session, per candidate schema version — counts by status (`validated`, `accepted`, `rejected`, `superseded`), average confidence, field-level acceptance rate.
- **ValidationFailureMetric** — periodic aggregation over deterministic validation outcomes (§ADR-013 amendment 3): failure category, count, first-seen / last-seen.
- **ReviewWorkloadMetric** — reviewer effort per session: candidates reviewed, average review latency, edits per candidate.
- **CorrectionRateMetric** — post-acceptance corrections against accepted candidates: measures true accuracy vs first-pass accuracy.
- **ShadowParityMetric** — periodic aggregation over `ShadowTelemetry`: engine parity rate, ingestion accuracy rate, isolation-test pass rate, feeding directly into ADR-015 cutover criteria.

Rules:

- Metric entities are **derived and append-only**. They do not participate in transactional writes and never feed back into operational decisions (which would violate ADR-013 amendment 2, confidence-is-informational).
- Metric entities are tenant-scoped (§9) with an explicit platform-scoped aggregate view accessible only under operator authority (ADR-012 amendment 2, audited).
- Metric records are immutable; corrections are additive (a later record supersedes an earlier one but does not overwrite it).
- The logical model does not fix aggregation window (hourly, daily, per-session). That is a Phase-3 or analytics-layer decision.

This gives operational analytics a defined home without polluting the transactional design.

---

## 27. Non-Functional Requirements (amendment 7)

The logical design records the following non-functional expectations. No implementation details are prescribed; these are goals the physical schema and operational runbooks must satisfy.

- **Scalability.** The model must accommodate the ADR-009 rollout arc: pilot cohort of a small number of schools, growing to a national deployment measured in hundreds to low thousands of tenants. Per-tenant volumes: hundreds of teachers, thousands of periods per session, tens of thousands of arrangement lines per session, low-millions of audit events per year at national scale. Design assumes tenant count grows, not tenant size (§20 assumption 1).
- **Availability.** The transactional surface (identity, arrangements, ingestion review, session lifecycle) is expected to be highly available during school-day operating hours per tenant timezone. Analytics and metric surfaces (§26) may be eventually consistent. Archived sessions (§21) are read-only and may be served from lower-tier storage.
- **Recoverability.** The model must support point-in-time recovery of tenant data to any point within the retention window. `V1Snapshot` (§4) is the recovery source for cutover-era incidents (ADR-015). Recovery of a single tenant must be possible without affecting others — the tenant-isolation contract (ADR-012) is a recovery boundary as well as an access boundary.
- **Observability.** Every tenant-affecting operation is observable via `AuditEvent` (§25 ordering rules apply). Resolver performance (ADR-012 amendment 5), ingestion throughput, and shadow-mode parity (ADR-015) are continuously measurable from the model's data. Operational lifecycle state (ADR-014 amendment 6) is directly queryable, not inferred.

These are goals for Phase 3 and Phase 4 to satisfy; the logical design commits only to not obstructing them.

---



To keep the boundary with Phase 3 crisp:

- No SQL. No `CREATE TABLE`, no `CREATE POLICY`, no `CREATE INDEX`.
- No PostgreSQL-specific type choices (`uuid` vs `bigint`, `jsonb` vs `json`, `timestamptz` vs `timestamp`).
- No specific RLS policy text.
- No index definitions — only index *intents*.
- No partitioning scheme.
- No concrete retention numbers for AuditEvent / ShadowTelemetry.
- No physical migration scripts.

All of these are Phase 3 deliverables and require this document to be approved first.

---

## Appendix B — Version 2.0 architecture checkpoint (recommendation)

Per user recommendation: before implementation begins, tag the repository with a `v2.0-architecture-frozen` marker. That tag should point at the commit containing:

- `docs/adr/ADR-001` through `docs/adr/ADR-015` (all Accepted).
- `docs/adr/ARCHITECTURE-COMPLETION-REPORT.md`.
- This document (once approved).

Any future change that would require reopening a foundational ADR is evaluated against that tag. The tag itself is not managed by this system — it is created by the human operator in the source control tool of record.

---

## Approval Gate

**Approved with minor amendments — 2026-07-19.** The seven review amendments are incorporated as §21–§27 and referenced from the Conformance Matrix (§0). No further logical redesign is scheduled. Phase 3 — Physical Database Schema and SQL Migration Design — may proceed against this document as the authoritative logical baseline.

