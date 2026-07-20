// M10 — Record a daily parity comparison between v1 and v2.
// The comparison logic itself is in ops.record_shadow_run (SECURITY DEFINER).

import { withContext, jsonResponse } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { recordAuditEvent } from "../_shared/audit.ts";

Deno.serve(withContext(
  {
    endpoint: "shadow-run-record",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["shadow.record"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const sessionId = assertUuid(body.session_id, "session_id");
    const orgunitId = assertUuid(body.orgunit_id, "orgunit_id");
    const runId = assertUuid(body.v2_run_id, "v2_run_id");
    const dateStr = String(body.arrangement_date ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new ContextError("SHADOW_RUN_INVALID", { field: "arrangement_date" });
    }
    const v1Ref = String(body.v1_reference ?? "").trim();
    if (!v1Ref) throw new ContextError("SHADOW_RUN_INVALID", { field: "v1_reference" });
    const cellsV1 = body.cells_v1 ?? [];
    const cellsV2 = body.cells_v2 ?? [];
    if (!Array.isArray(cellsV1) || !Array.isArray(cellsV2)) {
      throw new ContextError("SHADOW_RUN_INVALID", { field: "cells_v1|cells_v2", reason: "must be arrays" });
    }
    const telemetry = (body.telemetry && typeof body.telemetry === "object") ? body.telemetry : {};

    const { data, error } = await ctx.admin.schema("ops").rpc("record_shadow_run", {
      _session_id: sessionId,
      _orgunit_id: orgunitId,
      _arrangement_date: dateStr,
      _v1_reference: v1Ref,
      _v2_run_id: runId,
      _cells_v1: cellsV1,
      _cells_v2: cellsV2,
      _telemetry: telemetry,
      _actor_person_id: ctx.personId,
      _correlation_id: ctx.correlationId,
    });
    if (error) {
      const msg = (error.message ?? "").toLowerCase();
      if (msg.includes("session not found")) throw new ContextError("SESSION_NOT_FOUND");
      if (msg.includes("must be a json array")) throw new ContextError("SHADOW_RUN_INVALID", { hint: error.message });
      throw new ContextError("INTERNAL", { hint: error.message });
    }
    const shadowRunId = data as string;

    await recordAuditEvent(ctx, {
      event_type: "shadow.run_recorded",
      aggregate_type: "shadow_run",
      aggregate_id: shadowRunId,
      action: "create",
      payload: {
        session_id: sessionId,
        orgunit_id: orgunitId,
        arrangement_date: dateStr,
        v2_run_id: runId,
      },
    });

    return jsonResponse({ shadow_run_id: shadowRunId });
  },
));
