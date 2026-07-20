import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { previewCap } from "../_shared/arrangement/publish-service.ts";

Deno.serve(withContext(
  {
    endpoint: "arrangement-cap-preview",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["arrangement.draft.read"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const runId = assertUuid(body.run_id, "run_id");
    const cap = typeof body.weekly_cap === "number" && body.weekly_cap > 0
      ? Math.floor(body.weekly_cap) : undefined;
    const result = await previewCap(ctx, runId, cap);
    return jsonResponse({ run_id: runId, result });
  },
));
