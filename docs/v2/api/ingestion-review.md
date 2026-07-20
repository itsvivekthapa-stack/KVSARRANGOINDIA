---
Status: Delivered (M5)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Governing ADRs: ADR-007, ADR-012, ADR-013, ADR-014
---

# Ingestion Review & Confirmation API (M5)

Completes the ingestion pipeline started by M4. Four endpoints move candidates from `new` (M4 output) through **deterministic validation → immutable human decision → controlled promotion to canonical data**.

All endpoints go through `withContext` (M1). All privileged writes go through SECURITY DEFINER RPCs in the `ingestion` schema. Adapters and canonical tables are never touched directly by an Edge Function.

## Endpoints

### `POST /functions/v1/ingestion-validate-batch`

Runs the deterministic validation gate over all candidates in `new` state for a batch.

**Body**
```json
{ "batch_id": "uuid" }
```

**Response 200**
```json
{
  "batch_id": "uuid",
  "findings_inserted": 12,
  "candidates_touched": 34,
  "validated": 28,
  "invalid": 6
}
```

**Errors:** `INGESTION_BATCH_NOT_FOUND`, `INGESTION_BATCH_NOT_VALIDATABLE`, `CAPABILITY_DENIED`, `AUTH_*`.

**Idempotency:** re-running on the same batch inserts no duplicate findings (partial unique index on `(candidate_id, rule_key, severity, md5(detail))`) and transitions no additional candidates (only `new` candidates are touched).

---

### `POST /functions/v1/ingestion-review-decide`

Records an immutable per-candidate decision.

**Body**
```json
{
  "candidate_id": "uuid",
  "action": "accepted" | "rejected" | "corrected",
  "reason_code": "optional string",
  "correction_payload": { "...": "required if action=corrected" }
}
```

**Response 200**
```json
{ "review_action_id": "uuid", "candidate_id": "uuid", "action": "accepted" }
```

**Errors:** `INGESTION_CANDIDATE_NOT_FOUND`, `INGESTION_CANDIDATE_NOT_REVIEWABLE`, `INGESTION_CANDIDATE_HAS_ERRORS`, `INGESTION_ALREADY_REVIEWED`, `INGESTION_CORRECTION_REQUIRED`.

**Immutability:** one row per candidate in `ingestion.review_actions`. Corrections are new candidates + new review actions, never edits to the original.

---

### `POST /functions/v1/ingestion-candidate-promote`

Applies an accepted candidate to canonical.

**Body**
```json
{ "candidate_id": "uuid" }
```

**Response 200**
```json
{
  "candidate_id": "uuid",
  "canonical": { "schema": "academic", "table": "subjects", "id": "uuid" },
  "idempotent_hit": false
}
```

**Errors:** `INGESTION_CANDIDATE_NOT_FOUND`, `INGESTION_CANDIDATE_NOT_ACCEPTED`, `INGESTION_SESSION_NOT_MUTABLE`, `INGESTION_PROMOTION_UNSUPPORTED`.

**Supported types (M5):** `teacher`, `subject`, `room`, `section`, `person_role`.
**Unsupported (returns `INGESTION_PROMOTION_UNSUPPORTED`):** `timetable_slot`, `other` — scheduled for M6/M7 alongside the arrangement engine.

**Idempotency:** the promotion is recorded in `ingestion.promotions` (unique on `candidate_id`). Repeat calls return the original `canonical_id` with `"idempotent_hit": true`.

---

### `GET /functions/v1/ingestion-batch-summary?batch_id=uuid`

Aggregate view for the review UI header: state counts + finding severity counts. Backed by `api_read.v_ingestion_batch_summary`.

---

## Capability Model

| Capability | Roles |
|---|---|
| `ingestion.batch.validate` | Primary Administrator, Platform Operator, Ingestion Reviewer |
| `ingestion.candidate.review` | Primary Administrator, Platform Operator, Ingestion Reviewer |
| `ingestion.candidate.promote` | Primary Administrator, Platform Operator |
| `ingestion.candidate.read` | (from M4) + Ingestion Reviewer |

Cross-tenant access is impossible by construction: `withContext` binds `tenant_id`; base-table RLS enforces it; SECURITY DEFINER RPCs pin the tenant via the candidate/batch identity columns.

## Audit

Every stage emits exactly one `audit.events` row:

- `ingestion.validate` — batch id, findings inserted, validated/invalid counts.
- `ingestion.review` — candidate id, action, reason code, review action id.
- `ingestion.promote` — candidate id, canonical schema/table/id, `idempotent_hit`.

Audit failure aborts the whole request.
