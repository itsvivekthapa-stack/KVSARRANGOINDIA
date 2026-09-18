import { withContext, jsonResponse } from "../_shared/context.ts";

/**
 * M11 — Minimal Health Check.
 * Proves the Edge Function runtime, auth context, and DB connectivity.
 */
Deno.serve(withContext(
  {
    endpoint: "healthz",
    allowNoSession: true,
    methods: ["GET", "OPTIONS"],
  },
  async (ctx) => {
    // Verify DB connectivity with a lightweight check.
    const { data, error } = await ctx.admin.from("profiles").select("id").limit(1);

    if (error) {
      ctx.log("health_check_failed", { error: error.message });
      return jsonResponse({
        status: "unhealthy",
        error: "Database connectivity issue",
        correlation_id: ctx.correlationId,
      }, { status: 503 });
    }

    return jsonResponse({
      status: "ok",
      timestamp: new Date().toISOString(),
      correlation_id: ctx.correlationId,
      db: "connected",
    });
  },
));
