// M4 — POST /ingestion-cancel
// Cancels a pending batch. State transitions pending → rejected, outcome='cancelled'.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { cancel } from "../_shared/ingestion/service.ts";

Deno.serve(withContext(
  {
    endpoint: "ingestion-cancel",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["ingestion.artifact.submit"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const batchId = assertUuid(body.batch_id, "batch_id");
    await cancel(ctx, batchId);
    return jsonResponse({ batch_id: batchId, cancelled: true });
  },
));
