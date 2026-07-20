// M6 — POST /arrangement-draft-generate
import { withContext, jsonResponse } from "../_shared/context.ts";
import { readJson } from "../_shared/session.ts";
import { generateDraft } from "../_shared/arrangement/service.ts";

Deno.serve(withContext(
  {
    endpoint: "arrangement-draft-generate",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["arrangement.draft.generate"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const result = await generateDraft(ctx, body as never);
    return jsonResponse(result);
  },
));
