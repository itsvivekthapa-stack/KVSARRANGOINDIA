// M6 — GET /arrangement-run-get?run_id=...
import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid } from "../_shared/session.ts";
import { getRun } from "../_shared/arrangement/service.ts";

Deno.serve(withContext(
  {
    endpoint: "arrangement-run-get",
    methods: ["GET", "OPTIONS"],
    requireCapabilities: ["arrangement.draft.read"],
  },
  async (ctx, req) => {
    const url = new URL(req.url);
    const runId = assertUuid(url.searchParams.get("run_id"), "run_id");
    const data = await getRun(ctx, runId);
    return jsonResponse(data);
  },
));
