import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { reissueExportUrl } from "../_shared/export/export-service.ts";

Deno.serve(withContext(
  {
    endpoint: "arrangement-export-get",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["arrangement.export"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const exportId = assertUuid(body.export_id, "export_id");
    const result = await reissueExportUrl(ctx, exportId);
    return jsonResponse(result);
  },
));
