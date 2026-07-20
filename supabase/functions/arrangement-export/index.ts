import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { requestArrangementExport } from "../_shared/export/export-service.ts";

Deno.serve(withContext(
  {
    endpoint: "arrangement-export",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["arrangement.export"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const runId = assertUuid(body.run_id, "run_id");
    const result = await requestArrangementExport(ctx, runId);
    return jsonResponse(result);
  },
));
