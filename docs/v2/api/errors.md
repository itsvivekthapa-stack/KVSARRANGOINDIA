---
Status: Baseline (M1)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# API Error Codes

Stable, enumerated error codes returned by every Phase-5 Edge Function. Codes are contract; they must not change meaning across versions. Adding a new code is a minor version bump.

## Shape

```json
{
  "error": {
    "code": "CONTEXT_NO_ACTIVE_SESSION",
    "message": "Tenant has no active academic session",
    "details": { "tenant_id": "…" },
    "correlation_id": "…"
  }
}
```

## Codes (M1 baseline)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `AUTH_MISSING` | 401 | No Bearer token. | Sign in. |
| `AUTH_EXPIRED` | 401 | Token expired. | Refresh session. |
| `AUTH_INVALID` | 401 | Token malformed or rejected by auth server. | Sign in again. |
| `CONTEXT_NO_IDENTITY` | 403 | Authenticated but no `identity.identities` row. | Request access. |
| `CONTEXT_DISABLED_USER` | 403 | Identity exists but is not active. | Contact administrator. |
| `CONTEXT_NO_ACTIVE_SESSION` | 409 | Tenant has no active academic session. | Wait for admin to activate a session. |
| `CONTEXT_AMBIGUOUS` | 409 | Multiple candidate identities for auth uid. | Contact administrator (data issue). |
| `CAPABILITY_DENIED` | 403 | Defense-in-depth capability check failed. | Not permitted. |
| `METHOD_NOT_ALLOWED` | 405 | HTTP method not accepted by endpoint. | Fix caller. |
| `INTERNAL` | 500 | Unhandled server error. | Provide correlation id to support. |

## Codes added in M3 (Session Lifecycle API)

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `INVALID_INPUT` | 400 | Request body/params failed shape validation. | Fix caller. |
| `SESSION_NOT_FOUND` | 404 | Session id not visible under RLS or does not exist. | Verify caller's tenant/session context. |
| `SESSION_STATE_INVALID` | 409 | The session's current state does not permit this transition. | Refresh state; do not retry blindly. |
| `SESSION_HEALTH_FAILED` | 409 | `validate_session_health` reported failing checks. | Address failing checks and retry. |

Later milestones append their own codes (e.g. `ARRANGEMENT_CAP_EXCEEDED`, `INGESTION_CANDIDATE_FROZEN`). Every addition must land here in the same PR.

