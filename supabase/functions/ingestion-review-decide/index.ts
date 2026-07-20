// M5 — POST /ingestion-review-decide
// Records an immutable human decision on a candidate.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { readJson } from "../_shared/session.ts";
import { ContextError } from "../_shared/errors.ts";
import { reviewDecide, type ReviewAction } from "../_shared/ingestion/review-service.ts";

const ACTIONS: ReviewAction[] = ["accepted", "rejected", "corrected"];

Deno.serve(withContext(
  {
    endpoint: "ingestion-review-decide",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["ingestion.candidate.review"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const candidateId = body.candidate_id;
    const action = body.action;
    const reasonCode = body.reason_code ?? null;
    const correction = body.correction_payload ?? null;

    if (typeof candidateId !== "string" || candidateId.length !== 36) {
      throw new ContextError("INVALID_INPUT", { field: "candidate_id" });
    }
    if (!ACTIONS.includes(action as ReviewAction)) {
      throw new ContextError("INVALID_INPUT", { field: "action" });
    }
    if (reasonCode !== null && typeof reasonCode !== "string") {
      throw new ContextError("INVALID_INPUT", { field: "reason_code" });
    }
    if (correction !== null && (typeof correction !== "object" || Array.isArray(correction))) {
      throw new ContextError("INVALID_INPUT", { field: "correction_payload" });
    }

    const result = await reviewDecide(ctx, {
      candidateId, action: action as ReviewAction,
      reasonCode, correctionPayload: correction,
    });
    return jsonResponse({
      review_action_id: result.reviewActionId,
      candidate_id: result.candidateId,
      action: result.action,
    });
  },
));
