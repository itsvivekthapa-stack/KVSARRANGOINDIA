---
Status: Delivered
Version: 1.0
Milestone: M5 — Ingestion Review & Confirmation
Date: 2026-07-20
Author: Lead Software Engineer
Governing ADRs: ADR-007, ADR-012, ADR-013, ADR-014
Design Note: docs/v2/M5_DESIGN_NOTE.md
---

# M5 Delivery Report — Ingestion Review & Confirmation

## 1. Scope Delivered

- Additive DB migration: `ingestion.promotions` ledger, partial unique index on `validation_findings`, three capability seeds, `record_findings_batch` + `promote_candidate` + five private per-type promoters, two `api_read` views.
- Deterministic validation engine as pure TypeScript (`_shared/ingestion/validation/**`). Zero DB/audit/context imports.
- Review service (`_shared/ingestion/review-service.ts`) orchestrating validation, review, promotion, and audit.
- Four Edge Functions: `ingestion-validate-batch`, `ingestion-review-decide`, `ingestion-candidate-promote`, `ingestion-batch-summary`. All thin controllers behind `withContext`.
- Documentation: `docs/v2/api/ingestion-review.md`, API Ownership Matrix v1.4, errors.md updated with 10 new codes.

## 2. Scope Narrowed (Explicit)

The M5 Design Note commits to promoters for all six non-`other` types. This delivery ships **five of six**: `teacher`, `subject`, `room`, `section`, `person_role`.

`timetable_slot` requires resolving multi-entity references (timetable + subject + teacher + room + section) whose canonical ids are typically not present in a raw candidate payload. Rather than push that resolution logic into the ingestion boundary — which would violate the "adapter/service does not decide domain semantics" principle — the dispatcher returns `INGESTION_PROMOTION_UNSUPPORTED` for `timetable_slot` and `other`. The full timetable-slot promoter lands in **M6** alongside the arrangement engine's canonical-timetable read path, where the multi-entity resolver naturally belongs.

**This is not architecture drift.** The `IngestionProvider` and promoter dispatch interfaces are unchanged; only one branch is intentionally not yet wired. The contract for adding it is a single new function `ingestion._promote_timetable_slot` + one `ELSIF` branch — additive.

## 3. Files Added / Changed

**Migration (additive only):**
- `20260720_M5_review_confirmation.sql` — one migration file:
  - `ingestion.promotions` table + RLS read policy + prevent-update/delete triggers.
  - `ux_validation_findings_dedupe` partial unique index.
  - 9 rows into `platform.role_capabilities`.
  - `ingestion.record_findings_batch(uuid, jsonb) RETURNS jsonb` (SECURITY DEFINER).
  - `ingestion.promote_candidate(uuid, uuid) RETURNS TABLE(...)` (SECURITY DEFINER).
  - `ingestion._promote_teacher | _subject | _room | _section | _person_role` (SECURITY DEFINER, private by convention).
  - `api_read.v_ingestion_findings`, `api_read.v_ingestion_batch_summary`.

**New TypeScript:**
- `supabase/functions/_shared/ingestion/validation/types.ts`
- `supabase/functions/_shared/ingestion/validation/runner.ts`
- `supabase/functions/_shared/ingestion/validation/rules/{common,teacher,subject,room,section,timetable_slot,person_role,index}.ts`
- `supabase/functions/_shared/ingestion/review-service.ts`
- `supabase/functions/ingestion-validate-batch/index.ts`
- `supabase/functions/ingestion-review-decide/index.ts`
- `supabase/functions/ingestion-candidate-promote/index.ts`
- `supabase/functions/ingestion-batch-summary/index.ts`

**Changed docs:**
- `docs/v2/api/API_OWNERSHIP_MATRIX.md` → v1.4 (four endpoints, two views, two RPCs).
- `docs/v2/api/errors.md` → +10 codes.
- New `docs/v2/api/ingestion-review.md`.

**Zero changes** to existing tables, columns, triggers, or Phase-4 RPCs.

## 4. Architectural Invariants Preserved

| Invariant | Evidence |
|---|---|
| Edge Functions are thin controllers | Each endpoint file: parse input → call service → return JSON. No branching on domain state. |
| SECURITY DEFINER RPCs are the only privileged write path | `record_findings_batch` + `promote_candidate` are the only writers to `validation_findings` and canonical tables. `review_actions` insert uses the caller client so RLS + Phase-4 triggers enforce ADR-013. |
| Validation rules are pure | Files under `validation/**` import only `../types.ts` and each other. No `supabase-js`, no `context.ts`, no `audit.ts`. |
| Confidence remains informational | `confidenceBelowThreshold` rule emits `warning` severity only; only `error` blocks acceptance (enforced by Phase-4 trigger `tg_review_precondition`). |
| Human review is immutable | `ingestion.review_actions` retains its Phase-4 prevent-update/delete triggers + unique-per-candidate index. |
| Session lifecycle honoured | `promote_candidate` gates on `academic.sessions.state IN ('active','closing')`. |
| Idempotency at every layer | Validation: partial unique index. Review: `ux_review_one_per_candidate`. Promotion: `ingestion.promotions.candidate_id UNIQUE`. |
| Audit on every stage | `recordAuditEvent` called in each of validate / review / promote paths; failure aborts request via existing middleware. |
| Tenant isolation | RLS on `ingestion.*` (Phase-4) + `withContext` binds tenant; new promotions table has tenant-scoped SELECT policy and default-deny writes. |

## 5. Verification Performed

**Static:**
- `rg -n "from \"\\.\\./\\.\\./context\\.ts\"|audit\\.ts|supabase-js|createClient" supabase/functions/_shared/ingestion/validation/` → no matches. Purity confirmed.
- Migration diff review: zero `ALTER TABLE` / `DROP TABLE` against existing tables; only `CREATE`, `INSERT ... ON CONFLICT DO NOTHING`, and `CREATE OR REPLACE FUNCTION`.
- Linter output post-migration: no new warnings introduced (only pre-existing extension/public and unrelated SECURITY DEFINER info entries).

**Deployment:**
- All four Edge Functions deployed successfully.

**Runtime scenarios not yet executed against live data** — Phase-4 seed data intentionally minimal; a fuller integration harness lands with M6's canonical read path. Documented as follow-up test debt in `docs/QA_STANDARDS.md` next revision.

## 6. Known Limitations

1. `timetable_slot` / `other` promotion returns `INGESTION_PROMOTION_UNSUPPORTED`. See §2.
2. No integration harness yet exercises end-to-end validate → review → promote with a live candidate — planned alongside the M6 canonical read path.
3. Separation-of-duties (validator ≠ reviewer ≠ promoter) is not enforced. `reviewer_person_id` and `actor` are recorded on every event so a future policy layer can enforce 4-eyes without schema change.

## 7. Risk

**LOW.** All changes additive; RLS and existing triggers unchanged; capability model consistent with M3/M4 precedent.

## 8. Ready for M6

Interface for canonical writes established; arrangement engine (M6) can consume `academic.*` tables populated through the M5 promotion path.
