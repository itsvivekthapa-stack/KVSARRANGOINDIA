// M3 — GET /session-health
// Read-only pre-flight over academic.validate_session_health.
// No capability gate (every authenticated user may pre-flight their own session).

import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson, verifySessionInTenant } from "../_shared/session.ts";
import { recordAuditEvent } from "../_shared/audit.ts";
import { ContextError } from "../_shared/errors.ts";

Deno.serve(
  withContext(
    { endpoint: "session-health", methods: ["GET", "POST", "OPTIONS"] },
    async (ctx, req) => {
      const body = await readJson(req);
      const url = new URL(req.url);
      const raw = (body.session_id as string | undefined) ?? url.searchParams.get("session_id") ?? ctx.sessionId;
      if (!raw) throw new ContextError("SESSION_NOT_FOUND", { reason: "no session in context or body" });
      const sessionId = assertUuid(raw, "session_id");
      const session = await verifySessionInTenant(ctx, sessionId);

      const { data, error } = await ctx.db.schema("academic")
        .rpc("validate_session_health", { _session_id: sessionId });
      if (error) throw new ContextError("INTERNAL", { where: "validate_session_health", hint: error.message });

      const checks = (data ?? []) as Array<{ check_name: string; passed: boolean; detail: string }>;
      const failed = checks.filter((c) => !c.passed);

      await recordAuditEvent(ctx, {
        event_type: "session.lifecycle",
        aggregate_type: "academic.sessions",
        aggregate_id: sessionId,
        action: "read_sensitive",
        payload: {
          op: "health_checked",
          session_code: session.code,
          passed: failed.length === 0,
          failed_checks: failed.map((c) => c.check_name),
        },
      });

      return jsonResponse({
        session_id: sessionId,
        session_code: session.code,
        state: session.state,
        passed: failed.length === 0,
        checks,
      });
    },
  ),
);
