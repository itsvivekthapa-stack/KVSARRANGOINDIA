// M3 — POST /session-rollover-finalize
// Wraps academic.finalize_session_rollover. Irreversible.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson, verifySessionInTenant, mapRolloverError } from "../_shared/session.ts";
import { recordAuditEvent } from "../_shared/audit.ts";
import { ContextError } from "../_shared/errors.ts";

Deno.serve(
  withContext(
    {
      endpoint: "session-rollover-finalize",
      methods: ["POST", "OPTIONS"],
      requireCapabilities: ["session.rollover.execute"],
    },
    async (ctx, req) => {
      const body = await readJson(req);
      const newSessionId = assertUuid(body.new_session_id, "new_session_id");
      const draft = await verifySessionInTenant(ctx, newSessionId);
      if (draft.state !== "draft" || !draft.rollover_from_session_id) {
        throw new ContextError("SESSION_STATE_INVALID", {
          reason: "not a pending rollover draft",
          state: draft.state,
        });
      }

      const { error } = await ctx.db.schema("academic")
        .rpc("finalize_session_rollover", { _new_session_id: newSessionId });
      if (error) mapRolloverError(error);

      await recordAuditEvent(ctx, {
        event_type: "session.lifecycle",
        aggregate_type: "academic.sessions",
        aggregate_id: newSessionId,
        action: "publish",
        payload: {
          op: "rollover_finalized",
          new_session_id: newSessionId,
          new_session_code: draft.code,
          archived_source_session_id: draft.rollover_from_session_id,
          irreversible: true,
        },
      });

      return jsonResponse({
        new_session_id: newSessionId,
        archived_source_session_id: draft.rollover_from_session_id,
        state: "active",
      });
    },
  ),
);
