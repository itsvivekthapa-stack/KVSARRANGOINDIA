// M11 — Operator-facing break-glass write path (ADR-012 §A2).
// Records a single audited break-glass event. This does NOT perform the
// privileged action itself — it is the trail that MUST exist before the
// operator performs a cross-tenant read or write.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";
import { readJson } from "../_shared/session.ts";
import { recordAuditEvent } from "../_shared/audit.ts";

Deno.serve(withContext(
  {
    endpoint: "break-glass-record",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["platform.breakglass"],
    // Break-glass is inherently pre-session (may be invoked to debug a broken tenant).
    allowNoSession: true,
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const targetTenantId = body.target_tenant_id == null ? null : String(body.target_tenant_id);
    const reason = String(body.reason ?? "").trim();
    const operation = String(body.operation ?? "").trim();
    if (!reason) throw new ContextError("INVALID_INPUT", { field: "reason" });
    if (!operation) throw new ContextError("INVALID_INPUT", { field: "operation" });

    const { data, error } = await ctx.admin.schema("audit").rpc("record_breakglass", {
      _operator_person_id: ctx.personId,
      _target_tenant_id: targetTenantId,
      _reason: reason,
      _operation: operation,
      _correlation_id: ctx.correlationId,
    });
    if (error) {
      const msg = (error.message ?? "").toLowerCase();
      if (msg.includes("required")) throw new ContextError("INVALID_INPUT", { hint: error.message });
      throw new ContextError("INTERNAL", { hint: error.message });
    }

    // Mirror into the main audit stream for correlation with follow-on actions.
    await recordAuditEvent(ctx, {
      event_type: "platform.breakglass",
      aggregate_type: "breakglass_event",
      aggregate_id: data as string,
      action: "read_sensitive",
      payload: { target_tenant_id: targetTenantId, operation, reason },
    });

    return jsonResponse({ breakglass_event_id: data });
  },
));
