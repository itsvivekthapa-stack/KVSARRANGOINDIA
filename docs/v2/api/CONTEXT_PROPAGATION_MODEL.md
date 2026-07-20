---
Status: Architecture Note (permanent)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
Origin: M1 review (elevated from implementation observation to architecture guidance)
Applies to: All Phase-5 milestones and beyond
---

# Context Propagation Model — Edge Functions ↔ Database

This note is **normative**. It resolves a recurring design question: *"How does request context reach the database, and where is it enforced?"* Future contributors must read this before designing any new endpoint, RPC, or background job.

## 1. The platform constraint

Supabase Edge Functions call PostgreSQL through PgBouncer in transaction pooling mode via the PostgREST / supabase-js clients. A single logical "request" may span multiple pooled connections; there is **no guarantee** that two consecutive statements execute on the same backend.

Consequence: **connection-local state does not persist across statements** issued by supabase-js. That includes:

- `SET` (session-level GUCs)
- `SET LOCAL` outside an explicit transaction
- Temporary tables, prepared statements, advisory locks scoped to a session

Any design that assumes "I set a GUC at the start of the request and read it later" is unsafe on this platform and must be rejected at review.

## 2. Authoritative model (mandatory)

We propagate context by **identity**, not by connection state:

1. **JWT is the primary request identity.** The Supabase-issued JWT carries `auth.uid()`; every request re-establishes identity from that token.
2. **PostgREST handles authenticated database access.** The JWT-bound client (`ctx.db` in M1) issues queries under the caller's role. RLS policies read `auth.uid()` and derive tenant/orgunit scope via SECURITY DEFINER resolvers (Phase-4 `platform.*`).
3. **SECURITY DEFINER RPCs are the privileged execution boundary.** Anything that must run above RLS — cross-tenant maintenance, resolver lookups, audit sequence allocation, session rollover — is a SECURITY DEFINER function with pinned `search_path`, revoked-from-PUBLIC EXECUTE, and an explicit grant list.
4. **Connection-local context (`SET LOCAL` / GUCs) is permitted only inside a single transaction** established by that same RPC. It must never be set from the Edge Function and read from a later query. If a service needs multi-statement privileged context, wrap it in one SECURITY DEFINER function that opens the transaction, applies `SET LOCAL`, does the work, and returns.

## 3. Rules for future milestones

- **DO** derive tenant/session/orgunit exclusively from `platform.resolve_request_context(auth.uid())` (M1 `ContextService`).
- **DO** perform user-scoped reads and writes through `ctx.db` so RLS is the enforcement boundary.
- **DO** encapsulate any privileged multi-statement work in a single SECURITY DEFINER RPC.
- **DO NOT** call `SET` / `SET LOCAL` from Edge Function code and expect the next query to see it.
- **DO NOT** invent an application-side "tenant header" the database is asked to trust. The database trusts `auth.uid()` and the resolver alone.
- **DO NOT** cache resolved context across requests. Every request re-resolves.

## 4. Verification checklist (add to every design note)

Every future milestone design note must answer:

- [ ] Does any statement rely on connection-local state set by an earlier statement? *(Must be No — or must be wrapped in a single RPC transaction.)*
- [ ] Are all privileged operations SECURITY DEFINER with pinned `search_path` and explicit EXECUTE grants?
- [ ] Are all user-scoped reads issued through the JWT-bound client so RLS applies?
- [ ] Is the resolver (`platform.resolve_request_context`) the sole source of tenant/session/orgunit?

A design that cannot check all four boxes must be revised before implementation.

## 5. Cross-references

- ADR-010 — Boring infrastructure for v2
- ADR-011 — Identity and orgunit permissions
- ADR-012 — Tenant isolation contract (no privileged bypass)
- `docs/v2/api/REQUEST_LIFECYCLE.md` — canonical request flow
- `docs/v2/M1_DESIGN_NOTE.md` — reference implementation
