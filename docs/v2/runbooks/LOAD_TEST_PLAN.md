---
Status: Plan (M11)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# Load Test Plan

## Targets

Phase-5 SLOs (dev environment, cold Edge Function → first response):

| Endpoint | p95 | p99 | Notes |
|---|---|---|---|
| `session-health` | 300 ms | 800 ms | Trivial context resolve + RPC. |
| `ingestion-upload-init` | 500 ms | 1.2 s | Signed URL only. |
| `ingestion-submit` | 5 s | 12 s | Bounded by AI provider. |
| `arrangement-draft-generate` | 5 s | 10 s | ADR-019 G4 gen_p95 floor. |
| `arrangement-publish` | 1.5 s | 3 s | RPC + snapshot check. |
| `arrangement-export` | 3 s | 6 s | Deterministic pdf-lib render. |
| `shadow-summary` | 800 ms | 2 s | Read view + gate eval. |

## Workloads

Five profiles, each defined as `k6` scripts under `scripts/loadtest/` (produced at pilot handover):

1. **Morning peak** — 20 concurrent admin sessions across 5 tenants: `context → session-health → arrangement-draft-generate → arrangement-publish` loop, 15 min.
2. **Ingestion burst** — 10 admins uploading timetables in a 5-minute window: `ingestion-upload-init → ingestion-submit → ingestion-validate-batch → ingestion-candidate-promote`.
3. **Read fanout** — 200 concurrent student/teacher reads against `api_read.v_arrangement_run` for the current day, 10 min.
4. **Shadow harness** — 5 concurrent pilot operators posting `shadow-run-record` and `shadow-summary` for 5 sessions.
5. **Break-glass storm (negative)** — 20 unauthorized attempts against `break-glass-record`; expected 100 % `CAPABILITY_DENIED` with zero writes to `audit.breakglass_events`.

## Run recipe

```bash
# dev environment; warm one Edge Function per endpoint first
for fn in session-health arrangement-draft-generate arrangement-publish shadow-summary; do
  curl -sS -o /dev/null -H "Authorization: Bearer $JWT" "$SUPABASE_URL/functions/v1/$fn" || true
done

k6 run scripts/loadtest/01_morning_peak.js
```

Results are written to `docs/v2/evidence/loadtest_<date>_<workload>.md` and referenced from the Production Readiness Report.

## Exit criteria

A workload passes when:
- Every endpoint meets its p95 floor above.
- No 5xx rate exceeds ADR-019 G4 (`err_5xx_rate_max = 0.001`).
- No RLS regression (unauthorized read returns 4xx, not 5xx or data).
- Audit event count matches expected count within ±1.
