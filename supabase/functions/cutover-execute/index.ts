// M10 — Execute cutover for a (session, orgunit).
// All six ADR-019 gates are evaluated inside ops.record_cutover in a single
// transaction; the RPC refuses insertion on any failing gate.

import { withContext, jsonResponse, API_VERSION } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { recordAuditEvent } from "../_shared/audit.ts";

Deno.serve(withContext(
  {
    endpoint: "cutover-execute",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["cutover.execute"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const sessionId = assertUuid(body.session_id, "session_id");
    const orgunitId = assertUuid(body.orgunit_id, "orgunit_id");
    const signoffRef = String(body.administrator_signoff_ref ?? "").trim();
    if (!signoffRef) {
      throw new ContextError("INVALID_INPUT", { field: "administrator_signoff_ref" });
    }
    const startedAt = String(body.shadow_started_at ?? "");
    if (!startedAt || Number.isNaN(Date.parse(startedAt))) {
      throw new ContextError("INVALID_INPUT", { field: "shadow_started_at" });
    }

    // Choose the caller's most-privileged role for the audit record (deterministic order).
    const preferredRoleOrder = ["primary_admin", "operator", "admin"];
    const roleKey = preferredRoleOrder.find((r) => ctx.roleKeys.includes(r)) ?? ctx.roleKeys[0] ?? "unknown";

    // Renderer version: reuse the M9 export contract value from app_config if present.
    const { data: cfg } = await ctx.admin.schema("platform").from("app_config")
      .select("key,value").in("key", ["renderer.pdf_version"]);
    const rendererVersion = String(
      (cfg ?? []).find((r: { key: string }) => r.key === "renderer.pdf_version")?.value ?? "1",
    );

    const { data, error } = await ctx.admin.schema("ops").rpc("record_cutover", {
      _orgunit_id: orgunitId,
      _session_id: sessionId,
      _administrator_signoff_ref: signoffRef,
      _shadow_started_at: startedAt,
      _operator_person_id: ctx.personId,
      _operator_role_key: roleKey,
      _system_version: API_VERSION,
      _renderer_version: rendererVersion,
      _correlation_id: ctx.correlationId,
    });
    if (error) {
      const msg = (error.message ?? "");
      if (msg.toLowerCase().includes("cutover gates failed")) {
        // Attempt to surface structured gate results to the caller for triage.
        const gatesJson = msg.slice(msg.indexOf("{"));
        let details: Record<string, unknown> | undefined;
        try { details = { gates: JSON.parse(gatesJson) }; } catch { details = { hint: msg }; }
        throw new ContextError("CUTOVER_GATES_FAILED", details);
      }
      if (msg.toLowerCase().includes("session not found")) throw new ContextError("SESSION_NOT_FOUND");
      throw new ContextError("INTERNAL", { hint: msg });
    }

    const cutoverId = data as string;

    // Fetch the record so the audit payload includes gate results verbatim.
    const { data: rec } = await ctx.admin.schema("ops").from("cutover_records")
      .select("gate_results, divergence_taxonomy_counts, post_cutover_window_ends_at")
      .eq("id", cutoverId).maybeSingle();

    await recordAuditEvent(ctx, {
      event_type: "cutover.executed",
      aggregate_type: "cutover_record",
      aggregate_id: cutoverId,
      action: "publish",
      payload: {
        session_id: sessionId,
        orgunit_id: orgunitId,
        role_key: roleKey,
        gate_results: rec?.gate_results,
        divergence_taxonomy_counts: rec?.divergence_taxonomy_counts,
        post_cutover_window_ends_at: rec?.post_cutover_window_ends_at,
      },
    });

    return jsonResponse({
      cutover_record_id: cutoverId,
      post_cutover_window_ends_at: rec?.post_cutover_window_ends_at ?? null,
    });
  },
));
