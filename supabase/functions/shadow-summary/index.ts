// M10 — Read-side aggregation for the shadow-mode dashboard.
// Returns parity summary + live gate evaluation for a (session, orgunit).

import { withContext, jsonResponse } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";
import { assertUuid, readJson } from "../_shared/session.ts";

Deno.serve(withContext(
  {
    endpoint: "shadow-summary",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["shadow.read"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const sessionId = assertUuid(body.session_id, "session_id");
    const orgunitId = assertUuid(body.orgunit_id, "orgunit_id");
    const signoffRef = String(body.administrator_signoff_ref ?? "");

    // Parity summary (read view, RLS-enforced via caller JWT).
    const { data: summary, error: sErr } = await ctx.db
      .schema("api_read").from("v_shadow_parity_summary")
      .select("*").eq("session_id", sessionId).eq("orgunit_id", orgunitId).maybeSingle();
    if (sErr) throw new ContextError("INTERNAL", { hint: sErr.message });

    // Live gate evaluation via SECURITY DEFINER (still tenant-safe: caller identity resolved by context).
    const { data: gates, error: gErr } = await ctx.admin.schema("ops")
      .rpc("evaluate_cutover_gates", {
        _orgunit_id: orgunitId,
        _session_id: sessionId,
        _administrator_signoff_ref: signoffRef || null,
      });
    if (gErr) throw new ContextError("INTERNAL", { hint: gErr.message });

    return jsonResponse({
      session_id: sessionId,
      orgunit_id: orgunitId,
      summary: summary ?? null,
      gates: gates ?? null,
    });
  },
));
