---
Status: Contract (M3)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# Session Lifecycle API (M3)

Family of four Edge Function commands that expose the Phase-4 session-lifecycle RPCs as authenticated, audited, capability-gated HTTP endpoints. This is the first write surface in Phase 5 and establishes the audit-write pattern used by every subsequent command.

**Adheres to** `CONTEXT_PROPAGATION_MODEL.md` — no cross-statement GUC reliance; all state changes are single SECURITY DEFINER RPC invocations.

---

## Shared contract

- Base URL: `https://<project>.functions.supabase.co/functions/v1`
- Auth: `Authorization: Bearer <supabase-access-token>` (required on every call)
- Correlation: caller MAY send `X-Correlation-Id`; response always echoes `X-Correlation-Id`, `X-API-Version`, `X-Schema-Version`.
- All error responses use the shape in [`errors.md`](./errors.md).

Every success writes exactly one row into `audit.events` with:
- `event_kind = 'session.lifecycle'`
- `event_subkind` = mapped `action`
- `entity_schema/entity_table = academic/sessions`
- `entity_id` = subject session id
- `correlation_id` = request correlation id
- Monotonic `stream_sequence` allocated by `audit.next_sequence` per `tenant:<uuid>:YYYY-MM` stream.

---

## `GET|POST /session-health`

Pre-flight the health checks that gate a rollover.

- **Capability**: none — any authenticated user with an active tenant/session may call for their own session.
- **Input** (`?session_id=...` or JSON body `{ "session_id": uuid }`): optional. Defaults to `ctx.sessionId`.
- **Server-side validation**: `session_id` must belong to `ctx.tenantId` (RLS-scoped lookup) → else `SESSION_NOT_FOUND`.

### 200 OK

```json
{
  "session_id": "uuid",
  "session_code": "2026-27",
  "state": "active",
  "passed": true,
  "checks": [
    { "check_name": "…", "passed": true, "detail": "…" }
  ]
}
```

### Errors
`AUTH_*`, `CONTEXT_*`, `INVALID_INPUT`, `SESSION_NOT_FOUND`, `INTERNAL`.

### Audit
`event_subkind = 'read_sensitive'`, payload `{ op: 'health_checked', session_code, passed, failed_checks }`.

---

## `POST /session-rollover-begin`

Create a draft successor session for an active source session (ADR-014 A2). **Idempotent**: if a draft successor already exists for the source, the existing successor id is returned with `duplicate_call = true` and no new row is created.

- **Capability**: `session.rollover.execute`
- **Input** (JSON body):
  ```json
  {
    "source_session_id": "uuid",
    "new_code": "2027-28",
    "starts_on": "2027-04-01",
    "ends_on": "2028-03-31"
  }
  ```
- **Server-side validation**: source session visibility under RLS; existing-draft lookup; then RPC invocation.

### 200 OK

```json
{
  "source_session_id": "uuid",
  "new_session_id": "uuid",
  "duplicate_call": false
}
```

### Errors
`AUTH_*`, `CONTEXT_*`, `INVALID_INPUT`, `CAPABILITY_DENIED`, `SESSION_NOT_FOUND`, `SESSION_STATE_INVALID`, `SESSION_HEALTH_FAILED`, `INTERNAL`.

### Audit
`event_subkind = 'create'`, payload `{ op: 'rollover_began', source_session_id, source_session_code, new_session_id, new_code, starts_on, ends_on, duplicate_call }`.

---

## `POST /session-rollover-finalize`

Activate the draft successor and archive the source. **Irreversible** once the RPC returns success.

- **Capability**: `session.rollover.execute`
- **Input** (JSON body): `{ "new_session_id": "uuid" }`
- **Server-side validation**: draft must be in state `draft` with `rollover_from_session_id` set → else `SESSION_STATE_INVALID`.

### 200 OK

```json
{
  "new_session_id": "uuid",
  "archived_source_session_id": "uuid",
  "state": "active"
}
```

### Errors
`AUTH_*`, `CONTEXT_*`, `INVALID_INPUT`, `CAPABILITY_DENIED`, `SESSION_NOT_FOUND`, `SESSION_STATE_INVALID`, `INTERNAL`.

### Audit
`event_subkind = 'publish'`, payload `{ op: 'rollover_finalized', new_session_id, new_session_code, archived_source_session_id, irreversible: true }`.

---

## `POST /session-rollover-rollback`

Revert the draft successor while it has not yet been finalized (ADR-014 A1).

- **Capability**: `session.rollover.rollback` (narrower audience than `execute`).
- **Input** (JSON body): `{ "new_session_id": "uuid" }`
- **Server-side validation**: draft must be `draft`, `rollover_finalized_at` must be NULL → else `SESSION_STATE_INVALID`.

### 200 OK

```json
{
  "rolled_back_new_session_id": "uuid",
  "restored_source_session_id": "uuid"
}
```

### Errors
`AUTH_*`, `CONTEXT_*`, `INVALID_INPUT`, `CAPABILITY_DENIED`, `SESSION_NOT_FOUND`, `SESSION_STATE_INVALID`, `INTERNAL`.

### Audit
`event_subkind = 'delete'`, payload `{ op: 'rollover_rolled_back', rolled_back_new_session_id, restored_source_session_id, references_operation: 'rollover_began' }`. The `references_operation` field is the audit link back to the original begin event.

---

## Deterministic failure matrix

| Scenario | Result |
|---|---|
| Repeated `-begin` for same source | 200 OK with same `new_session_id`, `duplicate_call = true`, second audit row present. |
| Repeated `-finalize` for same draft after success | `SESSION_STATE_INVALID` (draft no longer in state `draft`). |
| Repeated `-rollback` after success | `SESSION_STATE_INVALID` (draft no longer exists). |
| `-rollback` after `-finalize` | `SESSION_STATE_INVALID` (guarded server-side AND by RPC). |
| Concurrent `-begin` on same source | One caller wins; second observes existing draft and returns `duplicate_call = true`. Row-level lock in RPC + idempotency lookup ensure no duplicate successors. |
| Concurrent `-finalize` on same draft | One caller wins; second returns `SESSION_STATE_INVALID`. RPC uses `SELECT … FOR UPDATE`. |
| Cross-tenant admin targets Tenant B session | `SESSION_NOT_FOUND` (RLS filters row before controller). |
| Reviewer / teacher / read-only caller | `CAPABILITY_DENIED` on `-begin`/`-finalize`/`-rollback`; `-health` succeeds for own session. |
| Archived session passed to `-begin` | `SESSION_STATE_INVALID` (RPC rejects non-active source). |
| Stale client retries `-finalize` after archive | `SESSION_STATE_INVALID`. |

## Authorization matrix (verified in test plan)

| Caller | `-health` | `-begin` | `-finalize` | `-rollback` |
|---|---|---|---|---|
| Platform operator | ✔ | ✔ | ✔ | ✔ |
| Tenant admin (Primary Administrator) | ✔ | ✔ | ✔ | ✔ |
| Orgunit admin | ✔ (own session) | ✖ `CAPABILITY_DENIED` | ✖ | ✖ |
| Reviewer | ✔ (own session) | ✖ | ✖ | ✖ |
| Teacher / read-only | ✔ (own session) | ✖ | ✖ | ✖ |
| Cross-tenant admin | ✖ `SESSION_NOT_FOUND` | ✖ `SESSION_NOT_FOUND` | ✖ `SESSION_NOT_FOUND` | ✖ `SESSION_NOT_FOUND` |
