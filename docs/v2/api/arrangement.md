# Arrangement API (M6)

Deterministic arrangement engine surface. Generation is a pure function of a
canonical input snapshot; publish and ledger increment are M7.

## Endpoints

### POST `/functions/v1/arrangement-draft-generate`

Capability: `arrangement.draft.generate` (tenant_admin, platform_operator)

Body:

```json
{
  "session_id": "uuid",
  "arrangement_date": "YYYY-MM-DD",
  "day_label": "MON",
  "period_count": 8,
  "orgunit_id": "uuid",
  "absentees": [
    { "teacher_id": "uuid", "kind": "FULL" },
    { "teacher_id": "uuid", "kind": "CUSTOM", "custom_periods": [3,4] }
  ],
  "options": {
    "weeklyCap": 36,
    "overCapOverride": false,
    "autoMerge": false,
    "suspendedClasses": []
  },
  "seed": "optional-string"
}
```

Response `200`:

```json
{
  "run_id": "uuid",
  "cell_count": 12,
  "vacant_count": 0,
  "over_cap_count": 0,
  "engine_version": "m6.0.0",
  "output_hash": "sha256-hex",
  "diagnostics": { "vacantCount": 0, "overCapCount": 0, "ruleCounts": {}, "warnings": [] }
}
```

### GET `/functions/v1/arrangement-run-get?run_id=…`

Capability: `arrangement.draft.read`. Returns the run row from
`api_read.v_arrangement_run` for replay/debug. Every call is audited as
`read_sensitive`.

### GET `/functions/v1/arrangement-run-list?session_id=…&arrangement_date=…&limit=…`

Capability: `arrangement.draft.read`. Paginated (max 200) list of runs
visible to the caller under RLS. Audited as `read_sensitive`.

## Errors

| Code | HTTP |
|---|---|
| `ARRANGEMENT_SESSION_NOT_MUTABLE` | 409 |
| `ARRANGEMENT_INPUT_INVALID` | 400 |
| `ARRANGEMENT_NO_CANDIDATE_TEACHERS` | 409 |
| `ARRANGEMENT_ENGINE_FAILURE` | 500 |
| `ARRANGEMENT_RUN_NOT_FOUND` | 404 |

## Determinism contract

Given identical `EngineInput` (canonical JSON, sorted keys), the engine
returns byte-identical `EngineOutput`. Both are SHA-256 hashed and stored on
`ops.arrangement_runs` as `input_hash` and `output_hash`. A future publish
step (M7) re-hashes the current canonical snapshot; drift produces
`ARRANGEMENT_STALE_INPUT`.

## Audit

- `arrangement.draft.generate` — one event per run.
- `arrangement.draft.generate.failed` — engine threw.
- `arrangement.draft.read` — sensitive read on `-get`/`-list`.
