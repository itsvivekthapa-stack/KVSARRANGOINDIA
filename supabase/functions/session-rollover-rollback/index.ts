// M3 — POST /session-rollover-rollback
// Wraps academic.rollback_session_rollover. Only valid while the draft has not been finalized.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson, verifySessionInTenant, mapRolloverError } from "../_shared/session.ts";
import { recordAuditEvent } from "../_shared/audit.ts";
import { ContextError } from "../_shared/errors.ts";

Deno.serve(
  withContext(
    {
      endpoint: "session-rollover-rollback",
      methods: ["POST", "OPTIONS"],
      requireCapabilities: ["session.rollover.rollback"],
    },
    async (ctx, req) => {
      const body = await readJson(req);
      const newSessionId = assertUuid(body.new_session_id, "new_session_id");
      const draft = await verifySessionInTenant(ctx, newSessionId);
      if (draft.state !== "draft" || !draft.rollover_from_session_id) {
        throw new ContextError("SESSION_STATE_INVALID", {
          reason: "not a reversible rollover draft",
          state: draft.state,
        });
      }
      if (draft.rollover_finalized_at) {
        throw new ContextError("SESSION_STATE_INVALID", {
          reason: "rollover already finalized",
        });
      }

      const { error } = await ctx.db.schema("academic")
        .rpc("rollback_session_rollover", { _new_session_id: newSessionId });
      if (error) mapRolloverError(error);

      await recordAuditEvent(ctx, {
        event_type: "session.lifecycle",
        aggregate_type: "academic.sessions",
        aggregate_id: newSessionId,
        action: "delete",
        payload: {
          op: "rollover_rolled_back",
          rolled_back_new_session_id: newSessionId,
          restored_source_session_id: draft.rollover_from_session_id,
          references_operation: "rollover_began",
        },
      });

      return jsonResponse({
        rolled_back_new_session_id: newSessionId,
        restored_source_session_id: draft.rollover_from_session_id,
      });
    },
  ),
);
