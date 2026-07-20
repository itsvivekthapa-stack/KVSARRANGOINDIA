// M1 reference endpoint — proves the auth + context pipeline end-to-end.
// Returns the API/schema version alongside a minimal, non-sensitive projection
// of the caller's canonical context so QA can verify resolution without leaking payload.

import { API_VERSION, SCHEMA_VERSION, jsonResponse, withContext } from "../_shared/context.ts";

Deno.serve(withContext(
  { endpoint: "system-version", allowNoSession: true, methods: ["GET", "OPTIONS"] },
  async (ctx) => {
    return jsonResponse({
      api_version: API_VERSION,
      schema_version: SCHEMA_VERSION,
      caller: {
        person_id: ctx.personId,
        tenant_id: ctx.tenantId,
        session_id: ctx.sessionId,
        orgunit_scope_count: ctx.orgunitScope.length,
        role_count: ctx.roleKeys.length,
      },
      correlation_id: ctx.correlationId,
    });
  },
));
