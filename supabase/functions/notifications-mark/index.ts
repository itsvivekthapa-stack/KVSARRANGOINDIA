import { withContext, jsonResponse } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";
import { assertUuid, readJson } from "../_shared/session.ts";

Deno.serve(withContext(
  {
    endpoint: "notifications-mark",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["notification.read.self"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const id = assertUuid(body.id, "id");
    const state = String(body.state ?? "");
    if (!["read", "dismissed", "unread"].includes(state)) {
      throw new ContextError("INVALID_INPUT", { field: "state" });
    }
    const patch: Record<string, unknown> = { state };
    if (state === "read") patch.read_at = new Date().toISOString();
    if (state === "unread") patch.read_at = null;

    const { data, error } = await ctx.db.schema("ops").from("notifications")
      .update(patch).eq("id", id).select("id, state, read_at").maybeSingle();
    if (error) throw new ContextError("INTERNAL", { hint: error.message });
    if (!data) throw new ContextError("NOTIFICATION_NOT_FOUND");
    return jsonResponse(data);
  },
));
