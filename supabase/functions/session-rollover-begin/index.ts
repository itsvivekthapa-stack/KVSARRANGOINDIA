// M3 — POST /session-rollover-begin
// Wraps academic.begin_session_rollover. Idempotent: if a draft successor
// already exists for the source, the existing successor id is returned.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson, verifySessionInTenant, mapRolloverError } from "../_shared/session.ts";
import { recordAuditEvent } from "../_shared/audit.ts";
import { ContextError } from "../_shared/errors.ts";

Deno.serve(
  withContext(
    {
      endpoint: "session-rollover-begin",
      methods: ["POST", "OPTIONS"],
      requireCapabilities: ["session.rollover.execute"],
    },
    async (ctx, req) => {
      const body = await readJson(req);
      const sessionId = assertUuid(body.source_session_id, "source_session_id");
      const newCode = body.new_code;
      const startsOn = body.starts_on;
      const endsOn = body.ends_on;
      if (typeof newCode !== "string" || newCode.length === 0) {
        throw new ContextError("INVALID_INPUT", { field: "new_code" });
      }
      if (typeof startsOn !== "string" || typeof endsOn !== "string") {
        throw new ContextError("INVALID_INPUT", { field: "starts_on|ends_on", reason: "ISO dates required" });
      }

      const source = await verifySessionInTenant(ctx, sessionId);

      // Idempotency: existing draft successor?
      const { data: existing, error: exErr } = await ctx.db.schema("academic")
        .from("sessions")
        .select("id, state")
        .eq("rollover_from_session_id", sessionId)
        .eq("state", "draft")
        .maybeSingle();
      if (exErr) throw new ContextError("INTERNAL", { where: "existing_draft_lookup", hint: exErr.message });

      let newSessionId: string;
      let duplicate = false;
      if (existing) {
        newSessionId = existing.id as string;
        duplicate = true;
      } else {
        const { data, error } = await ctx.db.schema("academic")
          .rpc("begin_session_rollover", {
            _source_session_id: sessionId,
            _new_code: newCode,
            _starts_on: startsOn,
            _ends_on: endsOn,
          });
        if (error) mapRolloverError(error);
        newSessionId = data as string;
      }

      await recordAuditEvent(ctx, {
        event_type: "session.lifecycle",
        aggregate_type: "academic.sessions",
        aggregate_id: sessionId,
        action: "create",
        payload: {
          op: "rollover_began",
          source_session_id: sessionId,
          source_session_code: source.code,
          new_session_id: newSessionId,
          new_code: newCode,
          starts_on: startsOn,
          ends_on: endsOn,
          duplicate_call: duplicate,
        },
      });

      return jsonResponse({
        source_session_id: sessionId,
        new_session_id: newSessionId,
        duplicate_call: duplicate,
      });
    },
  ),
);
