import { withContext, jsonResponse } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";

Deno.serve(withContext(
  {
    endpoint: "notifications-list",
    methods: ["GET", "OPTIONS"],
    requireCapabilities: ["notification.read.self"],
  },
  async (ctx, req) => {
    const url = new URL(req.url);
    const state = url.searchParams.get("state"); // optional: unread|read|dismissed
    const limitRaw = Number(url.searchParams.get("limit") ?? "50");
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, Math.floor(limitRaw)), 200) : 50;

    let q = ctx.db.schema("api_read").from("v_notifications_self")
      .select("id, kind, subject, body_md, payload, channel, state, created_at, read_at")
      .order("created_at", { ascending: false }).limit(limit);
    if (state) q = q.eq("state", state);
    const { data, error } = await q;
    if (error) throw new ContextError("INTERNAL", { hint: error.message });
    return jsonResponse({ items: data ?? [] });
  },
));
