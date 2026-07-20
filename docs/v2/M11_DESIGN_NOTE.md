---
Status: Approved (self-review, per continuous mode)
Version: 1.0
Milestone: M11 — Hardening & Pilot Readiness
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Depends on: M1–M10, ADR-005 through ADR-019
---

# M11 Design Note — Hardening & Pilot Readiness

## 0. Purpose

M11 is the final Phase-5 milestone. It does not add new product surface. It closes out the operational gaps required before pilot cutover: **break-glass execution path**, **load-test plan**, **chaos-drill catalogue**, and the **production readiness report**. The output is evidence, not features.

## 1. Scope

**In scope**
- One SECURITY DEFINER RPC `audit.record_breakglass(...)` + one Edge Function `break-glass-record` (ADR-012 §A2 completes end-to-end: the table exists, the write path did not).
- One new capability `platform.breakglass` granted only to `platform_operator`.
- Break-glass runbook: when it is legitimate to invoke, review workflow, revocation.
- Load-test plan: workloads, per-endpoint SLOs, run recipe, exit criteria.
- Chaos drill catalogue: five drills mapped to failure modes we care about.
- Production Readiness Report: the objective evidence that Phase 5 is complete.
- Phase 5 Completion Report (mirroring Phase 4).

**Out of scope**
- Two-operator sign-off for break-glass. ADR-012 explicitly leaves this to a future layer; the schema and API don't preclude adding it later.
- Automated post-cutover observation-window alerting elevation (deferred with the observation-window timestamp already stored in `cutover_records`).
- Multi-region failover drills — v2 is single-region per ADR-010.

## 2. Break-glass path

`audit.record_breakglass(_target_tenant_id, _reason, _operation, _correlation_id)` inserts into `audit.breakglass_events` under the operator's `person_id` (resolved from the request context). The existing `tg_breakglass_bi_require_reason` trigger enforces non-empty `reason` and `correlation_id`.

The Edge Function is the **only** documented write path. Direct `service_role` inserts remain technically possible; the runbook makes clear they are forbidden and reviewed weekly. Every insert becomes an `audit.events` row via the trigger network already installed in M7.

## 3. Load-test plan (summary — full plan in the runbook)

Five workloads, each with a target concurrent-user count, request mix, and per-endpoint p95 SLO. Executed with `k6` against a warmed dev environment; results captured to `docs/v2/evidence/loadtest_<date>.md`.

## 4. Chaos-drill catalogue (summary — full checklist in the runbook)

Five drills — Postgres primary restart, AI provider outage, Storage 5xx spike, pg_cron pause, RLS regression detection — each with a hypothesis, a fault-injection recipe, a pass criterion, and an on-call escalation trigger.

## 5. Production Readiness Report

An objective checklist covering: architecture completeness, capability coverage, RLS coverage, audit coverage, capacity plan, security posture, on-call, runbooks, DR, and pilot exit criteria. Every item is answered "yes / no / n/a" with a link to evidence — no prose-only claims.

## 6. Rollback

- Break-glass RPC + endpoint: drop the RPC, delete the Edge Function, remove the capability row. No user-facing surface depends on it.
- Documentation-only deliverables are additive; no rollback needed.
