// M5 — GET /ingestion-batch-summary?batch_id=...
// Read passthrough to api_read.v_ingestion_batch_summary.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { ContextError } from "../_shared/errors.ts";
import { getBatchSummary } from "../_shared/ingestion/review-service.ts";

Deno.serve(withContext(
  {
    endpoint: "ingestion-batch-summary",
    methods: ["GET", "OPTIONS"],
    requireCapabilities: ["ingestion.candidate.read"],
  },
  async (ctx, req) => {
    const url = new URL(req.url);
    const batchId = url.searchParams.get("batch_id") ?? "";
    if (batchId.length !== 36) {
      throw new ContextError("INVALID_INPUT", { field: "batch_id" });
    }
    const row = await getBatchSummary(ctx, batchId);
    return jsonResponse(row);
  },
));
