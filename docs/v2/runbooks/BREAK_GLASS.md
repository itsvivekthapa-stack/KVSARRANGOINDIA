---
Status: Runbook (M11)
Version: 1.0
Owner: KVS ARRANGO Engineering
Date: 2026-07-20
---

# Break-Glass Runbook (ADR-012 §A2)

## When is break-glass legitimate?

Only three situations justify a break-glass operation:

1. **Sev-1 tenant restore** — a school's data is inaccessible via normal APIs and a support ticket has already been opened.
2. **Security incident** — active investigation of a suspected isolation regression.
3. **Regulator or auditor request** — with written authorization from the owner.

If the situation is not one of these three, do not proceed. Break-glass is not a shortcut.

## Before invoking

1. Open a support/ops ticket with a stable ID.
2. Draft the exact operation you plan to perform in the ticket (read query, RPC name, or write SQL).
3. Get a second operator's ack in the ticket comments — this is the two-operator convention pending the ADR-012 future dual-actor layer.

## Invocation

```bash
curl -sS -X POST "$SUPABASE_URL/functions/v1/break-glass-record" \
  -H "Authorization: Bearer $OPERATOR_JWT" \
  -H "Content-Type: application/json" \
  -H "X-Correlation-Id: $TICKET_ID" \
  -d '{
    "target_tenant_id": "…tenant uuid or null for platform-wide…",
    "reason": "Sev-1 restore for KVS Arrango, ticket OPS-1234. Second operator ack: @nikunj",
    "operation": "SELECT * FROM ops.arrangement_runs WHERE arrangement_date = '\''2026-08-04'\''"
  }'
```

The endpoint requires the `platform.breakglass` capability (granted only to `platform_operator`). It writes one row to `audit.breakglass_events` and one mirrored row to `audit.events` with the same correlation id, then returns the event id. **No privileged action is performed by this endpoint** — you still perform the action yourself with `service_role` in your ops console. The log is the proof that the action was authorized.

## After invoking

1. Perform the specific operation named in `operation`. Do not deviate; if the scope changes, invoke break-glass again with the new operation.
2. Paste the returned `breakglass_event_id` into the ticket.
3. Close the ticket within 24h with a summary of what was done.

## Weekly review

Every Monday, the on-call lead runs:

```sql
select id, occurred_at, operator_person_id, target_tenant_id, reason, operation, correlation_id
  from audit.breakglass_events
 where occurred_at >= now() - interval '7 days'
 order by occurred_at desc;
```

Each row is reviewed against its ticket. Any row without a ticket is a policy violation and triggers a post-mortem.

## Revocation

If an operator no longer needs `platform_operator`, remove the role assignment in `identity.person_roles`. The capability is derived, not stored on the person, so revocation is immediate on the next request.

## What break-glass is NOT

- It is not a way to bypass RLS for a routine query.
- It is not a way to speed up a normal admin flow.
- It is not a way to skip capability checks — the `platform.breakglass` capability still governs the endpoint.
- It does not itself perform the privileged action. Auditability requires that logging precede the action.
