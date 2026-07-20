// M6 — GET /arrangement-run-list?session_id=&arrangement_date=&limit=
import { withContext, jsonResponse } from "../_shared/context.ts";
import { listRuns } from "../_shared/arrangement/service.ts";

Deno.serve(withContext(
  {
    endpoint: "arrangement-run-list",
    methods: ["GET", "OPTIONS"],
    requireCapabilities: ["arrangement.draft.read"],
  },
  async (ctx, req) => {
    const url = new URL(req.url);
    const rows = await listRuns(ctx, {
      session_id: url.searchParams.get("session_id") ?? undefined,
      arrangement_date: url.searchParams.get("arrangement_date") ?? undefined,
      limit: url.searchParams.get("limit") ? Number(url.searchParams.get("limit")) : undefined,
    });
    return jsonResponse({ items: rows, count: rows.length });
  },
));
