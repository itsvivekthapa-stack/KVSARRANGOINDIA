// M10 — Classify a shadow divergence as v2_bug / v1_bug / ambiguity (ADR-019 G2 taxonomy).

import { withContext, jsonResponse } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { recordAuditEvent } from "../_shared/audit.ts";

const CATEGORIES = new Set(["v2_bug", "v1_bug", "ambiguity"]);

Deno.serve(withContext(
  {
    endpoint: "shadow-divergence-classify",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["shadow.classify"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const divergenceId = assertUuid(body.divergence_id, "divergence_id");
    const category = String(body.category ?? "");
    if (!CATEGORIES.has(category)) {
      throw new ContextError("INVALID_INPUT", { field: "category", allowed: [...CATEGORIES] });
    }
    const notes = body.notes == null ? null : String(body.notes);

    const { error } = await ctx.admin.schema("ops").rpc("classify_divergence", {
      _divergence_id: divergenceId,
      _category: category,
      _notes: notes,
      _actor_person_id: ctx.personId,
    });
    if (error) {
      const msg = (error.message ?? "").toLowerCase();
      if (msg.includes("divergence not found")) throw new ContextError("SHADOW_DIVERGENCE_NOT_FOUND");
      throw new ContextError("INTERNAL", { hint: error.message });
    }

    await recordAuditEvent(ctx, {
      event_type: "shadow.divergence_classified",
      aggregate_type: "shadow_divergence",
      aggregate_id: divergenceId,
      action: "update",
      payload: { category },
    });

    return jsonResponse({ divergence_id: divergenceId, category });
  },
));
