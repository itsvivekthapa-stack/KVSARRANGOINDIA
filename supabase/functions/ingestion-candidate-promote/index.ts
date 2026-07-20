// M5 — POST /ingestion-candidate-promote
// Applies an accepted candidate to canonical. Idempotent.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { readJson } from "../_shared/session.ts";
import { ContextError } from "../_shared/errors.ts";
import { promoteCandidate } from "../_shared/ingestion/review-service.ts";

Deno.serve(withContext(
  {
    endpoint: "ingestion-candidate-promote",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["ingestion.candidate.promote"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const candidateId = body.candidate_id;
    if (typeof candidateId !== "string" || candidateId.length !== 36) {
      throw new ContextError("INVALID_INPUT", { field: "candidate_id" });
    }
    const result = await promoteCandidate(ctx, candidateId);
    return jsonResponse({
      candidate_id: result.candidateId,
      canonical: {
        schema: result.canonicalSchema,
        table: result.canonicalTable,
        id: result.canonicalId,
      },
      idempotent_hit: result.idempotentHit,
    });
  },
));
