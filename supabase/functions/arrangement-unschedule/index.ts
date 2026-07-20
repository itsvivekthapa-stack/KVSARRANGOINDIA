import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { unscheduleRun } from "../_shared/arrangement/publish-service.ts";

Deno.serve(withContext(
  {
    endpoint: "arrangement-unschedule",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["arrangement.schedule"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const runId = assertUuid(body.run_id, "run_id");
    const result = await unscheduleRun(ctx, runId);
    return jsonResponse({ run_id: runId, result });
  },
));
