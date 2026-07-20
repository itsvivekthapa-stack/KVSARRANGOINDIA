// M4 — GET /ingestion-candidate-get?id=<uuid>
// Tenant-scoped read of a single candidate row.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid } from "../_shared/session.ts";
import { ContextError } from "../_shared/errors.ts";
import { getCandidate } from "../_shared/ingestion/service.ts";

Deno.serve(withContext(
  {
    endpoint: "ingestion-candidate-get",
    methods: ["GET", "OPTIONS"],
    requireCapabilities: ["ingestion.candidate.read"],
  },
  async (ctx, req) => {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) throw new ContextError("INVALID_INPUT", { field: "id" });
    const candidateId = assertUuid(id, "id");
    const row = await getCandidate(ctx, candidateId);
    return jsonResponse({ candidate: row });
  },
));
