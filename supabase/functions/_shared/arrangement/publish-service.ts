// M7 — Publish / schedule orchestration.
// Responsibilities: recompute the current input hash under caller RLS (ADR-007
// stale-input guard), invoke SECURITY DEFINER RPCs, emit audit events.
// Business rules live in the RPCs; this layer only orchestrates.

import type { RequestContext } from "../context.ts";
import { ContextError } from "../errors.ts";
import { recordAuditEvent } from "../audit.ts";

const DEFAULT_WEEKLY_CAP = 6;

function mapPgError(msg: string | undefined): never {
  const m = msg ?? "";
  if (m.startsWith("ARRANGEMENT_STALE_INPUT")) {
    throw new ContextError("ARRANGEMENT_STALE_INPUT");
  }
  if (m.startsWith("ARRANGEMENT_CAP_EXCEEDED")) {
    const jsonStart = m.indexOf(":");
    let violations: unknown = null;
    if (jsonStart > -1) {
      try { violations = JSON.parse(m.slice(jsonStart + 1).trim()); } catch (_) { /* ignore */ }
    }
    throw new ContextError("ARRANGEMENT_CAP_EXCEEDED", { violations });
  }
  if (m.startsWith("ARRANGEMENT_SESSION_NOT_MUTABLE")) {
    throw new ContextError("ARRANGEMENT_SESSION_NOT_MUTABLE");
  }
  if (m.startsWith("ARRANGEMENT_RUN_NOT_PUBLISHABLE")) {
    throw new ContextError("ARRANGEMENT_RUN_NOT_PUBLISHABLE");
  }
  if (m.startsWith("ARRANGEMENT_NOT_SCHEDULABLE")) {
    throw new ContextError("ARRANGEMENT_NOT_SCHEDULABLE");
  }
  if (m.startsWith("ARRANGEMENT_SCHEDULE_IN_PAST")) {
    throw new ContextError("ARRANGEMENT_SCHEDULE_IN_PAST");
  }
  if (m.startsWith("ARRANGEMENT_RUN_NOT_FOUND")) {
    throw new ContextError("ARRANGEMENT_RUN_NOT_FOUND");
  }
  throw new ContextError("ARRANGEMENT_ENGINE_FAILURE", { detail: m });
}

async function fetchRunHash(ctx: RequestContext, runId: string): Promise<string | null> {
  const { data, error } = await ctx.db
    .schema("api_read")
    .from("v_arrangement_run")
    .select("input_hash")
    .eq("run_id", runId)
    .maybeSingle();
  if (error) throw new ContextError("ARRANGEMENT_ENGINE_FAILURE", { detail: error.message });
  if (!data) throw new ContextError("ARRANGEMENT_RUN_NOT_FOUND");
  return (data as { input_hash: string | null }).input_hash;
}

export async function publishRun(
  ctx: RequestContext,
  runId: string,
  weeklyCap: number = DEFAULT_WEEKLY_CAP,
) {
  const currentHash = await fetchRunHash(ctx, runId);
  const { data, error } = await ctx.admin.schema("ops").rpc("publish_arrangement_run", {
    p_run_id: runId,
    p_weekly_cap: weeklyCap,
    p_current_input_hash: currentHash,
    p_actor: ctx.personId,
  });
  if (error) mapPgError(error.message);

  await recordAuditEvent(ctx, {
    event_type: "arrangement.publish",
    aggregate_type: "arrangement_run",
    aggregate_id: runId,
    action: "update",
    payload: { run_id: runId, cap: weeklyCap, result: data },
  });
  return data;
}

export async function scheduleRun(
  ctx: RequestContext,
  runId: string,
  publishAt: string,
) {
  const { data, error } = await ctx.admin.schema("ops").rpc("schedule_arrangement_run", {
    p_run_id: runId,
    p_publish_at: publishAt,
    p_actor: ctx.personId,
  });
  if (error) mapPgError(error.message);
  await recordAuditEvent(ctx, {
    event_type: "arrangement.schedule",
    aggregate_type: "arrangement_run",
    aggregate_id: runId,
    action: "update",
    payload: { run_id: runId, publish_at: publishAt },
  });
  return data;
}

export async function unscheduleRun(ctx: RequestContext, runId: string) {
  const { data, error } = await ctx.admin.schema("ops").rpc("unschedule_arrangement_run", {
    p_run_id: runId,
    p_actor: ctx.personId,
  });
  if (error) mapPgError(error.message);
  await recordAuditEvent(ctx, {
    event_type: "arrangement.unschedule",
    aggregate_type: "arrangement_run",
    aggregate_id: runId,
    action: "update",
    payload: { run_id: runId },
  });
  return data;
}

export async function previewCap(
  ctx: RequestContext,
  runId: string,
  weeklyCap: number = DEFAULT_WEEKLY_CAP,
) {
  const { data, error } = await ctx.admin.schema("ops").rpc("preview_arrangement_cap", {
    p_run_id: runId,
    p_weekly_cap: weeklyCap,
  });
  if (error) mapPgError(error.message);
  await recordAuditEvent(ctx, {
    event_type: "arrangement.cap_preview",
    aggregate_type: "arrangement_run",
    aggregate_id: runId,
    action: "read_sensitive",
    payload: { run_id: runId, cap: weeklyCap },
  });
  return data;
}
