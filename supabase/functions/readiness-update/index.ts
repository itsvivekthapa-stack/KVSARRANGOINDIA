// M10 — Upsert an operational readiness checklist item (ADR-015 §7 / ADR-019 G5).

import { withContext, jsonResponse } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { recordAuditEvent } from "../_shared/audit.ts";

const STATUSES = new Set(["pending", "satisfied", "waived"]);

Deno.serve(withContext(
  {
    endpoint: "readiness-update",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["readiness.update"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const sessionId = assertUuid(body.session_id, "session_id");
    const orgunitId = assertUuid(body.orgunit_id, "orgunit_id");
    const itemKey = String(body.item_key ?? "").trim();
    if (!itemKey) throw new ContextError("READINESS_ITEM_INVALID", { field: "item_key" });
    const status = String(body.status ?? "");
    if (!STATUSES.has(status)) throw new ContextError("READINESS_ITEM_INVALID", { field: "status" });
    const evidence = body.evidence_ref == null ? null : String(body.evidence_ref);
    const waiver = body.waiver_reason == null ? null : String(body.waiver_reason);
    if (status === "waived" && !waiver) {
      throw new ContextError("READINESS_ITEM_INVALID", { field: "waiver_reason", reason: "required for waived" });
    }

    const { data, error } = await ctx.admin.schema("ops").rpc("upsert_readiness_check", {
      _orgunit_id: orgunitId,
      _session_id: sessionId,
      _item_key: itemKey,
      _status: status,
      _evidence_ref: evidence,
      _waiver_reason: waiver,
      _actor_person_id: ctx.personId,
    });
    if (error) {
      const msg = (error.message ?? "").toLowerCase();
      if (msg.includes("session not found")) throw new ContextError("SESSION_NOT_FOUND");
      if (msg.includes("waiver_reason")) {
        throw new ContextError("READINESS_ITEM_INVALID", { hint: error.message });
      }
      throw new ContextError("INTERNAL", { hint: error.message });
    }

    await recordAuditEvent(ctx, {
      event_type: "readiness.updated",
      aggregate_type: "readiness_check",
      aggregate_id: data as string,
      action: "update",
      payload: { session_id: sessionId, orgunit_id: orgunitId, item_key: itemKey, status },
    });

    return jsonResponse({ readiness_check_id: data, status });
  },
));
