---
Status: Baseline (M1)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# API Ownership Matrix

Canonical registry of every externally callable endpoint in the KVS ARRANGO v2 backend. Every new endpoint added by a later milestone MUST be appended here in the same PR that introduces it. Reviewers reject changes that omit the matrix update.

## Classification

- **PostgREST Read API** — auto-generated REST over `api_read.*` SECURITY DEFINER views. Read-only. RLS enforced via the underlying view logic.
- **Edge Function Command API** — state-changing HTTP endpoint under `/functions/v1/*`. Wrapped by `withContext` (M1) and audited.
- **PostgREST RPC** — direct RPC over a whitelisted SECURITY DEFINER function.
- **Internal-only Service** — invoked by scheduled jobs or other Edge Functions; never reachable from the client.

## Matrix

| Endpoint | Class | Purpose | Auth | Authorization Model | RLS Dependency | Expected Caller | Introduced |
|---|---|---|---|---|---|---|---|
| `GET /functions/v1/system-version` | Edge Function Command API | Return API/schema version + minimal caller context; reference endpoint proving the auth pipeline. | Required (Bearer JWT) | `withContext` resolves canonical identity; no capability required. | Uses `platform.resolve_request_context` (SECURITY DEFINER, tenant-pinned). | Admin UI, health probes, ops tooling. | M1 |
| `platform.resolve_request_context(uuid)` | Internal-only Service | Resolve caller's canonical context. | N/A (invoked with service role) | Tenant-pinned by `identity.identities.auth_user_id` lookup; input is caller's auth UID only. | SECURITY DEFINER read-only; EXECUTE granted to `authenticated`, `service_role`. | `ContextService` only. | M1 |

Future milestones (M2+) will extend this table with `session.*`, `ingestion.*`, `arrangement.*`, `admin.*`, `notify.*` families.

## Contribution Rules

1. Every new endpoint is added in the same PR that ships it.
2. Every deprecation flips the row to a `Deprecated` sub-table (kept for one release cycle).
3. Any endpoint whose caller is `service_role` must additionally document the audit event type written.
4. Any endpoint that bypasses `withContext` requires an explicit ADR — none are permitted at M1.
