---
Status: Draft — For Review
Version: 0.1
Milestone: M6 — Arrangement Engine Service
Date: 2026-07-20
Author: Lead Software Engineer
Governing ADRs: ADR-007 (deterministic core), ADR-010 (boring infra), ADR-012 (no privileged bypass), ADR-014 (session lifecycle)
Prerequisite ADRs required: NONE — all governing rules already ratified
Depends on: M1 (context), M2 (api_read), M5 (canonical data available via promotion)
---

# M6 Design Note — Arrangement Engine Service

## 1. Purpose

Move the deterministic arrangement generator from the legacy client-side `src/lib/generator.ts` into a **pure TypeScript service module** (`supabase/functions/_shared/arrangement/engine/**`) invoked by Edge Function commands. Persist inputs, outputs, and the explanation trace as an immutable **arrangement run** so every draft is reproducible and auditable.

**M6 delivers drafts only.** Publish, ledger increment, cap enforcement, and notifications are M7. This separation preserves ADR-007's rule that generation is a pure function of inputs; publish is the mutation event.

## 2. Non-Goals

- No publish state machine (M7).
- No `ops.weekly_sub_ledger` writes (M7).
- No notification enqueue (M7/M9).
- No PDF export (M9).
- No new AI calls anywhere in this path — the engine is deterministic (ADR-007).
- No canonical-schema mutations by the engine — it only *reads* canonical tables and *writes* to `ops.arrangement_runs` + `ops.arrangements` (draft rows only).
- No changes to the frozen Phase-4 schema. The engine adapts to whatever `academic.*` and `ops.*` already provide.

## 3. Architecture

```
Client (admin UI)
   │  POST /arrangement-draft-generate { session_id, date, absentees[], options }
   ▼
Edge Function (thin controller)
   │  withContext → capability: arrangement.draft.generate
   ▼
services/arrangement/service.ts
   │  1. Snapshot inputs via api_read/canonical reads (user client → RLS)
   │  2. Persist ops.arrangement_runs row (SECURITY DEFINER RPC) → run_id
   │  3. Invoke engine(pureInputs) → { assignments, trace, diagnostics }
   │  4. Persist ops.arrangements draft rows (SECURITY DEFINER RPC)
   │  5. Audit "arrangement.draft.generate"
   │  6. Return { run_id, arrangements: [...], diagnostics }
   ▼
services/arrangement/engine/**  ← ADR-007 pure core
   • No supabase-js imports
   • No fetch / network
   • No Date.now() — clock injected
   • No random — RNG injected & seeded from run_id
```

### 3.1 Purity boundary (enforced)

Files under `_shared/arrangement/engine/**` may import **only**:
- Types from `engine/types.ts`.
- Other engine modules.
- Standard-library pure helpers (no `Deno.*`, no `fetch`, no `crypto.randomUUID`).

The rule is enforced by a static grep in `docs/v2/M6_DELIVERY_REPORT.md` verification section (same technique as M5 for the validation engine).

### 3.2 Determinism guarantees

Given the same `EngineInput` (session_id, date, absentee set, canonical timetable snapshot, policy rules, weekly ledger snapshot, seed), the engine returns byte-identical output. This is asserted by property tests (§7) and, at runtime, by hashing the input + output on every run row (`input_hash`, `output_hash`) so replay can detect drift.

### 3.3 Snapshot-in, snapshot-out

The service **materialises canonical reads into a plain `EngineInput` object before calling the engine**. The engine never talks to the database. Consequences:

- Reads happen under the caller's RLS (user client) — the engine cannot accidentally escape tenant scope.
- The snapshot is stored on `ops.arrangement_runs.input_snapshot` (jsonb) so the exact draft can be re-derived in an audit or bug replay.
- Later publish (M7) will re-hash the snapshot to confirm the run is still valid against current canonical data; if not, publish is rejected with `ARRANGEMENT_STALE_INPUT`.

## 4. Persistence Contract

### 4.1 Reuse of Phase-4 tables

`ops.arrangement_runs` and `ops.arrangements` already exist (Milestone 5 of Phase 4). The design uses them as-is. If a required column is missing (e.g. `input_snapshot jsonb`, `input_hash text`, `output_hash text`, `engine_version text`, `seed text`, `diagnostics jsonb`), the additive migration below adds them — **no drops, no type changes, no policy weakening**.

### 4.2 Additive migration (proposed)

```sql
-- ops.arrangement_runs: add reproducibility columns if not present
ALTER TABLE ops.arrangement_runs
  ADD COLUMN IF NOT EXISTS engine_version   text,
  ADD COLUMN IF NOT EXISTS seed             text,
  ADD COLUMN IF NOT EXISTS input_snapshot   jsonb,
  ADD COLUMN IF NOT EXISTS input_hash       text,
  ADD COLUMN IF NOT EXISTS output_hash      text,
  ADD COLUMN IF NOT EXISTS diagnostics      jsonb;

-- Prevent mutation of a completed run's core reproducibility fields
CREATE OR REPLACE FUNCTION ops.tg_run_reproducibility_immutable() ...

-- Two new capability keys
INSERT INTO platform.role_capabilities(role_key, capability_key) VALUES
  ('tenant_admin',     'arrangement.draft.generate'),
  ('platform_operator','arrangement.draft.generate'),
  ('tenant_admin',     'arrangement.draft.read'),
  ('platform_operator','arrangement.draft.read'),
  ('reviewer',         'arrangement.draft.read')
ON CONFLICT DO NOTHING;

-- Two new SECURITY DEFINER RPCs, in `ops` schema:
--   ops.begin_arrangement_run(session_id uuid, date date, seed text, input_snapshot jsonb, input_hash text, engine_version text) RETURNS uuid
--   ops.record_arrangement_draft(run_id uuid, draft_rows jsonb, output_hash text, diagnostics jsonb) RETURNS int
```

No existing policy or trigger is altered. All new fields are nullable to keep pre-existing rows valid.

### 4.3 Read surface

One new view for M6:

```sql
CREATE OR REPLACE VIEW api_read.v_arrangement_run
  WITH (security_invoker = true) AS
SELECT id AS run_id, tenant_id, session_id, scheduled_for, status,
       engine_version, seed, input_hash, output_hash, diagnostics,
       created_at, created_by
FROM ops.arrangement_runs;
```

Existing `v_arrangements_current` and `v_arrangements_own_drafts` (M2) already cover the arrangement rows themselves.

## 5. Endpoints

| Endpoint | Method | Capability | Purpose |
|---|---|---|---|
| `/functions/v1/arrangement-draft-generate` | POST | `arrangement.draft.generate` | Create a new run + draft arrangements. |
| `/functions/v1/arrangement-run-get` | GET | `arrangement.draft.read` | Fetch a run's snapshot + diagnostics for replay/debug. |
| `/functions/v1/arrangement-run-list` | GET | `arrangement.draft.read` | Paginated list, filtered by session/date. |

All three are thin controllers; only `-generate` writes.

## 6. Engine Module Layout

```
supabase/functions/_shared/arrangement/
  service.ts                ← orchestration, RPCs, audit (impure by design)
  engine/
    index.ts                ← public entry: run(input) → output
    types.ts                ← EngineInput, EngineOutput, Diagnostics
    rules/
      sat-cca-pool.ts       ← Sat CCA pool rule
      pgt-senior-gate.ts    ← PGT-only for XI/XII
      teacher-fallback.ts   ← Vijay/Anjali XI C, Harpreet XII A
      bare-cla.ts           ← Bare CLA handling
      merge-limits.ts       ← Auto-merge cap
    solver/
      assignment.ts         ← Deterministic assignment loop
      scoring.ts            ← Load-balance scoring, tie-breakers
      seeded-rng.ts         ← Mulberry32; seed from run_id
    trace.ts                ← Explanation trace builder
```

Rule files map 1:1 to the invariants recorded in project memory (`arrangement-engine`). Each rule exports:
```ts
export const rule: EngineRule = { key, appliesTo, evaluate };
```
so adding/removing a rule is a registry edit, not a solver rewrite.

## 7. Testing Strategy

Four layers, all required before M6 is marked done:

1. **Unit** — every rule in isolation.
2. **Property-based** (fast-check style): for random legal inputs the engine must satisfy each invariant (no double-booking, cap respected, senior gate never violated, deterministic for same seed).
3. **Golden fixtures** — a corpus of `(input.json, expected-output.json, expected-trace.json)` derived from `src/lib/generator.ts` regression cases; the port is not accepted until every fixture matches byte-for-byte (with one exception documented in the delivery report if inevitable).
4. **Contract tests** for the three Edge Functions.

Integration under a genuine non-privileged role (per the M9 deployment verification checklist) is executed and evidenced in the delivery report.

## 8. Audit

- `arrangement.draft.generate` — one event per run, payload = `{ run_id, session_id, scheduled_for, input_hash, output_hash, draft_count, engine_version, seed }`.
- `arrangement.draft.read` — sensitive-read audit on `-get` and `-list` (following M3 `session-health` precedent).

Audit failure aborts the request. `correlation_id` propagates end-to-end.

## 9. Error Contracts (added to `errors.md`)

| Code | HTTP | Meaning |
|---|---|---|
| `ARRANGEMENT_SESSION_NOT_MUTABLE` | 409 | Session state ∉ {active, closing}. |
| `ARRANGEMENT_INPUT_INVALID` | 400 | Absentee list references unknown/foreign persons or empty date. |
| `ARRANGEMENT_NO_CANDIDATE_TEACHERS` | 409 | Engine ran but produced zero assignments — diagnostics attached. |
| `ARRANGEMENT_ENGINE_FAILURE` | 500 | Engine threw; run row marked failed; correlation id returned. |
| `ARRANGEMENT_RUN_NOT_FOUND` | 404 | Not visible under RLS. |

## 10. Compatibility with the Legacy Path

`src/lib/generator.ts` remains untouched. The port is additive; a later cutover milestone (M10 shadow mode) diffs the two implementations on live inputs and only then is the client redirected. There is no dual-write and no cross-implementation state.

## 11. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Determinism drift from an accidental `Math.random`/`Date.now` | Static grep in the delivery report; RNG and clock injected. |
| Snapshot bloat on `input_snapshot` | Store only the projection the engine actually reads; hash before storing; watch payload sizes in M11 hardening. |
| Rule regressions during the port | Golden-fixture harness; byte-identical acceptance. |
| Canonical data gaps because M5 only promotes 5-of-6 types (no `timetable_slot`) | Explicitly documented as an integration test blocker; the engine reads whatever the timetable tables contain today. M6 does not require M5 to complete `timetable_slot`. |

## 12. Deliverables Checklist

- [ ] Additive migration (columns, triggers, RPCs, capabilities, view).
- [ ] `_shared/arrangement/engine/**` (pure) + `_shared/arrangement/service.ts` (orchestration).
- [ ] Three Edge Functions deployed.
- [ ] Golden-fixture corpus + property tests green.
- [ ] `docs/v2/api/arrangement.md`, API Ownership Matrix → v1.5, errors.md +5 codes.
- [ ] `docs/v2/M6_DELIVERY_REPORT.md` with static-purity evidence and deployment verification.

---

**Requesting review.** On approval, I will execute in this order: migration → engine module + fixtures → service + endpoints → docs → delivery report → open M7.
