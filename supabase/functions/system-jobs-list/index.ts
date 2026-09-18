// M8 — GET /system-jobs-list  → last 200 job runs from cron.job_run_details.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";

Deno.serve(withContext(
  {
    endpoint: "system-jobs-list",
    methods: ["GET", "OPTIONS"],
    requireCapabilities: ["platform.jobs.read"],
  },
  async (ctx) => {
    const { data, error } = await ctx.db
      .schema("api_read")
      .from("v_job_runs")
      .select("*")
      .limit(200);
    if (error) throw new ContextError("INTERNAL", { detail: error.message });
    return jsonResponse({ runs: data ?? [] });
  },
));
