// M1 — Thin wrapper around audit.next_sequence() + audit.events insert.
// Every state-changing service must funnel writes through here.
// Read-only endpoints (like system-version) do not need to call this.

import type { RequestContext } from "./context.ts";

export interface AuditEventInput {
  event_type: string;              // e.g. "arrangement.publish", "context.capability_denied"
  aggregate_type: string;          // e.g. "arrangement", "context"
  aggregate_id?: string | null;
  action: "create" | "update" | "delete" | "publish" | "confirm" | "deny" | "read_sensitive";
  payload?: Record<string, unknown>;
}

export async function recordAuditEvent(ctx: RequestContext, ev: AuditEventInput): Promise<void> {
  const { error } = await ctx.admin.schema("audit").rpc("record_event", {
    _tenant_id: ctx.tenantId,
    _actor_person_id: ctx.personId,
    _session_id: ctx.sessionId,
    _correlation_id: ctx.correlationId,
    _event_type: ev.event_type,
    _aggregate_type: ev.aggregate_type,
    _aggregate_id: ev.aggregate_id ?? null,
    _action: ev.action,
    _payload: ev.payload ?? {},
  });
  if (error) {
    // Audit is a hard requirement — surface as unhandled to the middleware, which will 500.
    throw new Error(`audit.record_event failed: ${error.message}`);
  }
}
