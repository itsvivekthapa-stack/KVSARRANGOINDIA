---
Status: Baseline (M1)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# Observability Model

Production observability for KVS ARRANGO v2 backend. Established at M1; extended per milestone.

## 1. Structured logging

- **Format:** single-line JSON per event, written to stdout by every Edge Function. Ingested by Lovable Cloud log pipeline.
- **Required fields:** `ts` (ISO-8601), `correlation_id` (uuid), `endpoint` (function name), `event` (short slug), plus event-specific fields.
- **Baseline events:** `request_start`, `request_end`, `request_error`, `request_unhandled`, `capability_denied`.
- **PII discipline:** never log JWTs, email addresses, phone numbers, or free-text payload bodies. Log identifiers (uuid) only.

## 2. Correlation / request IDs

- Generated in `withContext` (uuid v4) if the client does not supply `X-Correlation-Id`.
- Echoed on every response and every log line.
- Passed to `audit.record_event(_correlation_id => …)` so a log line, an audit row, and a support ticket all reconcile.

## 3. Audit correlation

- Every state-changing write goes through `recordAuditEvent(ctx, …)` (M1 wrapper).
- Audit rows carry: `correlation_id`, `actor_person_id`, `tenant_id`, `session_id`, `event_type`, `aggregate_type/id`, `action`, `payload`, monotonic sequence.
- Audit is append-only; corrections use supersedes semantics (Phase 4 metrics pattern).

## 4. Metrics collection

Populated by scheduled jobs (M8) into the Phase-4 `metrics.*` tables:

| Metric | Source | Cadence |
|---|---|---|
| `ingestion_accuracy` | ingestion confirmation pipeline (M5) | on confirm |
| `validation_failures` | ingestion validation gate (M5) | on failure |
| `session_health` | `academic.validate_session_health` | nightly (M8) |
| `arrangement_publish_latency` | publish job (M7) | on publish |
| `resolver_performance` | `platform.resolve_request_context` timing | sampled per request |

## 5. Health endpoints

- `GET /functions/v1/system-version` (M1) — returns API/schema version + caller context; used as a liveness+auth probe.
- `GET /functions/v1/system-health` (M8) — will return DB reachability, active session presence, next audit partition status. Not shipped in M1.

## 6. Operational dashboards

Deliverable in M8, backed by the metrics tables above. Baseline panels:

1. Request volume and error rate per endpoint (from structured logs).
2. p50/p95/p99 latency per endpoint.
3. `resolver_performance` p95 (context resolution SLO: <50 ms server-side).
4. Ingestion accuracy trend (per school).
5. Break-glass event count (should be near zero).
6. Audit sequence continuity check (gaps = incident).

## 7. Related architecture notes

- `docs/v2/api/CONTEXT_PROPAGATION_MODEL.md` — normative. Explains why request context is carried by JWT + resolver rather than connection-local GUCs, and where SECURITY DEFINER RPCs are the correct escape hatch. Read before designing any new observed operation.

## 8. Follow-ups (not in M1)

- Rate limiting (per-tenant + per-endpoint) — schedule for M11 hardening.
- Distributed tracing (OpenTelemetry) — deferred; correlation id is sufficient at current scale.
- External alerting (PagerDuty/Slack) — configured in M11 alongside pilot readiness.
