# M5 Design Note — Ingestion Review & Confirmation

**Status:** Proposed
**Date:** 2026-07-20
**Author:** Lead Software Engineer
**Governing ADRs:** ADR-007 (deterministic core), ADR-012 (tenant isolation), ADR-013 (ingestion contract), ADR-014 (session lifecycle)
**Depends on:** M1 (Context), M2 (Read Surface), M3 (Session Lifecycle), M4 (Ingestion API), Phase-4 `ingestion.*` schema
**New ADR required?** **No.** ADR-013 already freezes the deterministic validation gate, informational confidence, and mandatory human confirmation. ADR-007/012/014 govern the write path. All M5 decisions are engineering choreography over frozen architecture.

---

## 1. Purpose

M4 landed artifacts as `ingestion.candidates` in state `new`. M5 completes the ingestion pipeline:

1. **Deterministic validation gate** — pure functions that inspect each candidate and either promote it to `validated` or mark it `invalid`, writing `ingestion.validation_findings` (append-only, per ADR-013 Amendment 3).
2. **Human review surface** — list findings and candidates by batch; expose per-candidate review commands.
3. **Human confirmation** — `accept` / `reject` / `correct` a candidate; write `ingestion.review_actions` (append-only, one per candidate).
4. **Promotion to canonical** — on `accept`/`corrected`, apply the candidate's payload to the appropriate canonical table (`academic.*`, `identity.*`, `ops.*`) via a SECURITY DEFINER promotion RPC dispatched by `candidate_type`.
5. **Audit** — every state transition (validate, accept, reject, correct, promote) emits `audit.record_event`.

M5 stops at *promotion*. It does not redesign canonical models, does not add new candidate types beyond those Phase-4 enumerates (`teacher`, `subject`, `room`, `section`, `timetable_slot`, `person_role`, `other`), and does not touch arrangement generation (M6).

---

## 2. Non-Goals

- No new candidate types or payload schemas (frozen by ADR-013 §version compatibility).
- No auto-accept on high confidence (ADR-013: confidence is informational).
- No cross-provider retries or re-parsing (ADR-017, out of scope).
- No batch-level "accept all" that bypasses per-candidate human confirmation.
- No changes to `ingestion.*` DDL beyond additive RPCs and capability seeds.
- No new AI calls. Validation is 100% deterministic TypeScript + SQL.

---

## 3. Surface

Four Edge Functions, all thin controllers behind `withContext` (M1) with capability enforcement:

| Endpoint | Verb | Capability | Purpose |
|---|---|---|---|
| `ingestion-validate-batch` | POST | `ingestion.batch.validate` | Run deterministic validation gate over all `new` candidates in a batch; write findings; transition each to `validated` or `invalid` |
| `ingestion-review-decide` | POST | `ingestion.candidate.review` | Record a per-candidate decision (`accepted` \| `rejected` \| `corrected`), enforce ADR-013 preconditions |
| `ingestion-candidate-promote` | POST | `ingestion.candidate.promote` | Promote an accepted candidate into its canonical table via dispatch RPC |
| `ingestion-batch-summary` | GET | `ingestion.candidate.read` | Return counts by state + finding severity (feeds review UI header) |

**Read access** for candidates + findings comes through M2 read surface: extend with

- `api_read.v_ingestion_findings` (per-candidate finding rows, security_invoker, RLS-enforced)
- `api_read.v_ingestion_batch_summary` (aggregate view)

`v_ingestion_candidates` already exists from M4.

`ingestion-review-decide` and `ingestion-candidate-promote` are separate endpoints on purpose: accepting a candidate is a *human intent* recorded immutably; promotion is a *system effect* that can be retried after transient DB errors without recording a second human decision. This preserves the audit chain: "who approved" is orthogonal to "when did the system apply."

---

## 4. Request Lifecycle

```
Client                Edge Function                 Service Layer                    DB
  |                        |                             |                                |
  |  POST validate-batch ->|                             |                                |
  |                        | withContext --------------->|                                |
  |                        |                             | load candidates (new)          |
  |                        |                             | for each: run rule chain (pure)|
  |                        |                             | RPC: record_findings_batch --->| ingestion.validation_findings
  |                        |                             |                                | ingestion.candidates.state
  |                        |                             | audit.record_event ----------->| audit.events
  |  <-- {counts} ---------|                             |                                |
  |                        |                             |                                |
  |  POST review-decide -->|                             |                                |
  |                        | withContext --------------->|                                |
  |                        |                             | RPC: record_review_action ---->| ingestion.review_actions
  |                        |                             |   (trigger enforces ADR-013)   | (precondition trigger)
  |                        |                             | audit.record_event ----------->|
  |  <-- {action_id} ------|                             |                                |
  |                        |                             |                                |
  |  POST candidate-promote|                             |                                |
  |                        | withContext --------------->|                                |
  |                        |                             | RPC: promote_candidate(id) --->| dispatch on candidate_type
  |                        |                             |                                | -> canonical INSERT/UPDATE
  |                        |                             |                                | ingestion.candidates.state='superseded'
  |                        |                             | audit.record_event ----------->|
  |  <-- {canonical_id} ---|                             |                                |
```

Every step carries `correlation_id`; no step bypasses `withContext`.

---

## 5. Deterministic Validation Gate

**Location.** Pure TypeScript in `supabase/functions/_shared/ingestion/validation/`:

- `types.ts` — `Finding`, `Severity = 'info'|'warning'|'error'`, `RuleContext`
- `rules/index.ts` — rule registry keyed by `candidate_type`
- `rules/teacher.ts`, `rules/subject.ts`, `rules/room.ts`, `rules/section.ts`, `rules/timetable_slot.ts`, `rules/person_role.ts`
- `runner.ts` — applies the rule chain for a candidate and returns `Finding[]`

**Rule contract** (pure, deterministic, side-effect free):

```ts
type Rule = (candidate: CandidateView, ctx: RuleContext) => Finding[];
interface RuleContext {
  tenantId: string;
  sessionId: string;
  // read-only lookups pre-fetched by the runner, not live queries
  existingExternalKeys: Set<string>;
  supportedSchemaVersions: Set<string>;
}
```

**Rules never touch the DB.** The runner pre-fetches lookup sets once per batch and passes them in — this keeps rule tests trivial and makes M5 identical to future property-based testing.

**Initial rule set** (M5 delivery; more added as new candidate types arrive):

| Rule | Applies to | Severity | Check |
|---|---|---|---|
| `required-fields` | all | error | payload contains type-specific required keys |
| `schema-version-supported` | all | error | `candidate_schema_version` present in `supported_schema_versions` (redundant with trigger; caught earlier for clearer UX) |
| `external-key-unique-within-batch` | teacher/subject/room/section | error | no duplicate `external_key` in same batch |
| `confidence-below-threshold` | all | warning | `confidence < 0.6` (informational only — never blocks) |
| `session-scope-consistency` | all | error | payload does not reference entities outside `session_id` |
| `timetable-slot-well-formed` | timetable_slot | error | valid day/period/section/teacher/subject refs |
| `person-role-effective-dates` | person_role | error | `valid_from <= valid_to`, non-null when required |

Every rule emits `Finding` with `rule_key` matching the file/rule id for traceability. `rule_key` values are documented alongside their definitions.

**Confidence stays informational.** A `warning`-severity finding never blocks acceptance. Only `error` severity blocks (already enforced by `tg_review_precondition`).

---

## 6. Persistence Contract

Two additive SECURITY DEFINER RPCs. No schema changes to existing tables.

### 6.1 `ingestion.record_findings_batch(p_batch_id uuid, p_findings jsonb)`

- Inserts many findings in one transaction (atomic per batch).
- Transitions each affected candidate:
  - has ≥1 `error` finding → state `invalid`
  - otherwise → state `validated`
- Idempotent on `(candidate_id, rule_key, severity, detail)`: re-running the gate on an unchanged batch is a no-op. Uniqueness is enforced by a partial unique index we add in the M5 DB delta (additive, on `ingestion.validation_findings`).
- Returns aggregate counts.

### 6.2 `ingestion.promote_candidate(p_candidate_id uuid)`

- Preconditions (enforced inside the function; all deterministic):
  1. Candidate state is `accepted` OR (state is `validated` AND a `corrected` review action exists).
  2. Parent session is `active` or `closing` (ADR-014: archived sessions immutable).
  3. Tenant/orgunit scope matches the caller's resolved context.
- Dispatches on `candidate_type` to a private per-type promoter (`ingestion._promote_teacher`, etc.). Each promoter is:
  - Pure SQL, deterministic, additive (INSERT or effective-dated UPDATE only).
  - Writes to exactly one canonical schema (`academic`, `identity`, or `ops`).
  - Records the resulting canonical id on the candidate's `provenance.promoted_to`.
  - Sets candidate state to `superseded` (matches existing check constraint; signals "no longer live in ingestion").
- Idempotent on candidate id: repeated calls return the same `canonical_id` from `provenance.promoted_to` without re-inserting.
- Records an audit event with `capability = 'ingestion.candidate.promote'`, `candidate_id`, `canonical_id`, and `candidate_type`.

**No promoter writes across multiple canonical schemas.** Multi-fact candidates (e.g., a timetable slot that implies a new section) are decomposed at parse time into separate candidates — M4's responsibility, already respected.

**`other` type** has no promoter; attempting to promote returns `INGESTION_PROMOTION_UNSUPPORTED`.

---

## 7. Authorization

New capability keys to seed in `platform.role_capabilities`:

| Capability | Purpose |
|---|---|
| `ingestion.batch.validate` | Trigger the deterministic gate on a batch |
| `ingestion.candidate.review` | Record accept/reject/correct decision |
| `ingestion.candidate.promote` | Apply an accepted candidate to canonical |

Role mappings (initial, additive to M4):

- **Primary Administrator:** all three.
- **School Coordinator:** all three, scoped by orgunit ancestry (RLS-enforced).
- **Teacher:** none.

**Separation of duties** is a policy decision we defer to product (not architecture) — the DB does not currently prevent the same person from validating, accepting, and promoting. We record `reviewer_person_id` on `review_actions` and `actor` on every audit event so any future 4-eyes rule is enforceable in a policy layer without schema change.

---

## 8. Idempotency & Concurrency

| Operation | Idempotency key | Concurrency handling |
|---|---|---|
| Validate batch | `(batch_id, rule set version)` | Partial unique index on findings; second call is a no-op |
| Review decide | `(candidate_id)` | Existing `ux_review_one_per_candidate` unique index; second call returns `INGESTION_ALREADY_REVIEWED` |
| Promote | `(candidate_id)` | Guarded by `provenance.promoted_to` presence check inside RPC |
| Batch summary | pure read | N/A |

Concurrent validate-batch calls on the same batch: first wins, second is a no-op due to the unique index. Concurrent promote calls: DB row lock on the candidate row inside the RPC; loser sees the winner's `canonical_id`.

---

## 9. Error Contracts

Additions to `errors.md`:

| Code | HTTP | When |
|---|---|---|
| `INGESTION_BATCH_NOT_FOUND` | 404 | batch id unknown or cross-tenant |
| `INGESTION_BATCH_NOT_VALIDATABLE` | 409 | batch has no `new` candidates |
| `INGESTION_CANDIDATE_NOT_FOUND` | 404 | id unknown or cross-tenant |
| `INGESTION_CANDIDATE_NOT_REVIEWABLE` | 409 | state ∉ {validated, invalid} |
| `INGESTION_CANDIDATE_HAS_ERRORS` | 409 | attempt to accept with unresolved error findings |
| `INGESTION_ALREADY_REVIEWED` | 409 | review action already exists |
| `INGESTION_ALREADY_PROMOTED` | 200 | promote called twice; returns original `canonical_id` |
| `INGESTION_PROMOTION_UNSUPPORTED` | 400 | candidate_type has no promoter (`other`) |
| `INGESTION_SESSION_NOT_MUTABLE` | 409 | session is `draft` or `archived` |
| `INGESTION_CORRECTION_REQUIRED` | 400 | `action='corrected'` without `correction_payload` |
| `AUTHZ_DENIED` | 403 | inherited from M1 |

All deterministic. No free-form messages leak candidate payload internals.

---

## 10. Audit

Every M5 write emits exactly one `audit.record_event`:

- `correlation_id`, `actor`, `tenant_id`, `orgunit_id`, `session_id`
- `capability` = one of the three new keys
- `resource_type` = `ingestion.batch` | `ingestion.candidate`
- `resource_id`
- `outcome` = `success` | `no_op` | `denied` | `error`
- `detail` = `{ counts?, findings_delta?, canonical_id?, candidate_type? }`

Audit failure aborts the whole request; no silent success (M1 pipeline behaviour, unchanged).

---

## 11. Observability

Additions to `OBSERVABILITY.md`:

- **Validation gate:** batches validated / hour, mean rule count per candidate, p95 gate latency per batch size, error-severity finding rate per rule.
- **Review flow:** review actions per hour by action type, time-to-first-decision per batch, rejection rate per rule.
- **Promotion:** promotion success/failure per candidate_type, promotion latency, idempotent-hit rate.
- **Backlog:** candidates by state per tenant (feeds admin dashboard).

All keyed on tenant + orgunit for isolation.

---

## 12. Testing (mandatory before delivery)

1. **Validation happy path** — batch with clean candidates → all → `validated`; findings table only has warnings/info.
2. **Validation error path** — candidate with missing required field → `invalid`; error finding recorded; second run is a no-op.
3. **Warning-only** — low-confidence candidate → `validated` (never blocked); warning finding recorded.
4. **Review preconditions** — attempt to accept `new` candidate → `INGESTION_CANDIDATE_NOT_REVIEWABLE`.
5. **Reject-with-errors path** — candidate in `invalid` state can be rejected; cannot be accepted.
6. **Correction path** — `action='corrected'` without `correction_payload` → `INGESTION_CORRECTION_REQUIRED`.
7. **Idempotent review** — second decision on same candidate → `INGESTION_ALREADY_REVIEWED`.
8. **Promotion happy path per type** — one test per canonical promoter (`teacher`, `subject`, `room`, `section`, `timetable_slot`, `person_role`); asserts canonical row created and `provenance.promoted_to` set.
9. **Promotion idempotency** — second promote returns original `canonical_id`, no duplicate canonical row, no second audit event with `outcome='success'` (records `no_op`).
10. **Session lifecycle** — attempt to promote when session is `archived` → `INGESTION_SESSION_NOT_MUTABLE`.
11. **Cross-tenant isolation** — attempt to validate/review/promote another tenant's batch → RLS denies before the RPC executes; audit not written; error body carries no leaked data.
12. **Rule purity static check** — CI grep asserts `rules/*.ts` do not import DB client, audit, or context modules.
13. **Rule determinism** — property test: same input → same finding set, independent of order.
14. **Concurrent promote** — two simultaneous promote calls → both succeed observably (same `canonical_id`), one canonical row.
15. **Fail-closed auth** — missing JWT / missing capability → 401/403; no DB write.

---

## 13. Files to Add / Change

**New:**

- `supabase/functions/_shared/ingestion/validation/types.ts`
- `supabase/functions/_shared/ingestion/validation/runner.ts`
- `supabase/functions/_shared/ingestion/validation/rules/{teacher,subject,room,section,timetable_slot,person_role}.ts`
- `supabase/functions/_shared/ingestion/validation/rules/index.ts`
- `supabase/functions/_shared/ingestion/review-service.ts` — orchestrates review + promotion RPCs + audit
- `supabase/functions/ingestion-validate-batch/index.ts`
- `supabase/functions/ingestion-review-decide/index.ts`
- `supabase/functions/ingestion-candidate-promote/index.ts`
- `supabase/functions/ingestion-batch-summary/index.ts`
- `docs/v2/api/ingestion-review.md`
- `docs/v2/M5_DELIVERY_REPORT.md` (post-implementation)

**Additive DB migration (no changes to existing tables):**

- Partial unique index on `ingestion.validation_findings(candidate_id, rule_key, severity, md5(detail::text))`.
- Function `ingestion.record_findings_batch(uuid, jsonb) RETURNS jsonb` (SECURITY DEFINER).
- Function `ingestion.promote_candidate(uuid) RETURNS uuid` (SECURITY DEFINER) + six private per-type promoters.
- View `api_read.v_ingestion_findings` (security_invoker).
- View `api_read.v_ingestion_batch_summary` (security_invoker).
- Seed three new rows in `platform.role_capabilities` + role mappings.

**Changed docs:**

- `docs/v2/api/API_OWNERSHIP_MATRIX.md` — add four endpoints, two views.
- `docs/v2/api/errors.md` — add ten new codes.
- `docs/v2/OBSERVABILITY.md` — add validation/review/promotion dashboards.

---

## 14. Open Questions (implementation-time, not blockers)

1. Whether `ingestion-batch-summary` should live as an Edge Function or purely as a read view. Leaning: view + PostgREST, drop the endpoint. Will confirm during implementation.
2. Whether `correction_payload` should re-run the validation gate on itself before allowing promotion. Leaning: yes, deterministic guarantee. Implementation detail.
3. Retention window for `superseded` candidates (ADR-013 says temporary). Leaning: 30-day sweeper via M8 job, out of M5 scope.

---

## 15. Definition of Done

- Four Edge Functions deployed, thin controllers only; no business logic outside service + RPC.
- Deterministic validation gate: pure TS, DB-free rules, static-import check green.
- Additive DB migration applied; zero changes to existing tables.
- All 15 test scenarios green.
- Documentation synchronized (API Matrix, errors, observability, `api/ingestion-review.md`).
- Zero architecture drift; zero direct writes to `ingestion.*` or canonical tables from Edge Functions.
- M5 Delivery Report submitted for review.

---

Awaiting decision. On approval, M5 implementation begins with the additive DB migration (RPCs, views, capability seeds), followed by validation rules, service, and endpoints.
