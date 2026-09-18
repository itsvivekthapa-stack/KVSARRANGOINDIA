import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { ContextError } from "../_shared/errors.ts";
import { scheduleRun } from "../_shared/arrangement/publish-service.ts";

Deno.serve(withContext(
  {
    endpoint: "arrangement-schedule",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["arrangement.schedule"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const runId = assertUuid(body.run_id, "run_id");
    const publishAt = body.publish_at;
    if (typeof publishAt !== "string" || !publishAt) {
      throw new ContextError("INVALID_INPUT", { field: "publish_at" });
    }
    const result = await scheduleRun(ctx, runId, publishAt);
    return jsonResponse({ run_id: runId, result });
  },
));
