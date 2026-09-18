// M5 — POST /ingestion-validate-batch
// Runs the deterministic validation gate over a batch's 'new' candidates.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { readJson } from "../_shared/session.ts";
import { ContextError } from "../_shared/errors.ts";
import { validateBatch } from "../_shared/ingestion/review-service.ts";

Deno.serve(withContext(
  {
    endpoint: "ingestion-validate-batch",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["ingestion.batch.validate"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const batchId = body.batch_id;
    if (typeof batchId !== "string" || batchId.length !== 36) {
      throw new ContextError("INVALID_INPUT", { field: "batch_id" });
    }
    const result = await validateBatch(ctx, batchId);
    return jsonResponse({
      batch_id: result.batchId,
      findings_inserted: result.findingsInserted,
      candidates_touched: result.candidatesTouched,
      validated: result.validated,
      invalid: result.invalid,
    });
  },
));
