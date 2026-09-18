---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-010 — Keep infrastructure boring for v2

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)

## Context

The temptation at the multi-tenant redesign step is to also swap the stack: dedicated microservices, a message bus, a separate analytics warehouse, per-tenant databases. None of those are justified by our current or projected v2 load. The real work of v2 is domain correctness (ADR-006), safe rollout (ADR-005, ADR-009), and governance (ADR-008). Infrastructure novelty would consume budget that belongs to those.

## Decision

v2 continues on the current stack:

- **Frontend:** Vite SPA on Firebase Hosting (ADR-001), same deploy pipeline.
- **Backend:** Lovable Cloud (managed Postgres + RLS + auth + storage + edge functions), same as v1 (ADR-002).
- **Multi-tenancy:** shared schema with `school_id` on every tenant row, enforced by RLS. **Not** a database-per-tenant.
- **No message bus, no microservices, no separate analytics store** at v2.0. Add them only when a specific, measured need appears.

New infrastructure components require their own ADR that names the concrete problem they solve, the load number that made the current stack insufficient, and the operational cost being accepted.

## Consequences

**Good**
- Engineering effort stays on domain, rollout, and governance — the actual v2 risks.
- Ops surface stays small; the team supporting a national rollout stays small.
- Postgres + RLS scales comfortably past the pilot and well into the first expansion cohorts.

**Bad / neutral**
- Shared-schema tenancy means one bad query can affect multiple tenants; we mitigate with RLS, indexed `school_id`, and query review.
- We will eventually outgrow parts of this stack; that is a v3 conversation, not a v2 one.

## Alternatives considered

- **Database-per-tenant.** Rejected at current scale: massive ops overhead, painful cross-tenant reporting, no measured benefit for 1,200 schools of this workload.
- **Microservice split of the engine.** Rejected: the engine is a pure function over a bounded input; a service boundary would add latency and deployment complexity for no correctness gain.
- **Introducing a message bus / event store now.** Rejected: no current workflow needs asynchronous fan-out; premature.
