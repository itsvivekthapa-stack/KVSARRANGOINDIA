// M8 — POST /system-jobs-run  { job: "publish-due-arrangements" | "ingestion-sweep-stale" | ... }
// On-demand operator trigger; same SQL functions cron invokes.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { readJson } from "../_shared/session.ts";
import { ContextError } from "../_shared/errors.ts";
import { recordAuditEvent } from "../_shared/audit.ts";

const JOB_REGISTRY: Record<string, { schema: string; fn: string }> = {
  "publish-due-arrangements": { schema: "ops",       fn: "job_publish_due_arrangements" },
  "ingestion-sweep-stale":    { schema: "ingestion", fn: "job_sweep_stale_batches" },
  "session-health-recheck":   { schema: "academic",  fn: "job_recheck_session_health" },
  "ledger-integrity-scan":    { schema: "ops",       fn: "job_ledger_integrity_scan" },
  "audit-partition-ensure":   { schema: "audit",     fn: "job_ensure_next_partition" },
};

Deno.serve(withContext(
  {
    endpoint: "system-jobs-run",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["platform.jobs.run"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const key = String(body.job ?? "");
    const entry = JOB_REGISTRY[key];
    if (!entry) throw new ContextError("INVALID_INPUT", { field: "job", allowed: Object.keys(JOB_REGISTRY) });

    const { data, error } = await ctx.admin.schema(entry.schema).rpc(entry.fn);
    if (error) throw new ContextError("INTERNAL", { detail: error.message });

    await recordAuditEvent(ctx, {
      event_type: `job.${key}.manual_run`,
      aggregate_type: "job",
      aggregate_id: key,
      action: "update",
      payload: { result: data },
    });
    return jsonResponse({ job: key, result: data });
  },
));
