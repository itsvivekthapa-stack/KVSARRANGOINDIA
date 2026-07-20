// M6 — Arrangement service (impure orchestration layer).
// Responsibilities: snapshot canonical inputs under RLS, hash, open run,
// invoke pure engine, persist output via SECURITY DEFINER RPC, emit audit.

import type { RequestContext } from "../context.ts";
import { ContextError } from "../errors.ts";
import { recordAuditEvent } from "../audit.ts";
import { runEngine, ENGINE_VERSION } from "./engine/index.ts";
import type {
  AbsenteeView,
  EngineInput,
  SectionCellView,
  TeacherView,
  WeeklyLoadView,
} from "./engine/types.ts";

export interface GenerateDraftRequest {
  session_id: string;
  arrangement_date: string;   // YYYY-MM-DD
  day_label: string;
  period_count: number;
  orgunit_id: string;
  absentees: Array<{
    teacher_id: string;
    kind: AbsenteeView["kind"];
    custom_periods?: number[];
  }>;
  options?: Partial<EngineInput["options"]>;
  seed?: string;
}

export interface GenerateDraftResponse {
  run_id: string;
  cell_count: number;
  vacant_count: number;
  over_cap_count: number;
  engine_version: string;
  output_hash: string;
  diagnostics: unknown;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonicalJson).join(",") + "]";
  const keys = Object.keys(v as Record<string, unknown>).sort();
  return "{" + keys.map((k) =>
    JSON.stringify(k) + ":" + canonicalJson((v as Record<string, unknown>)[k])
  ).join(",") + "}";
}

async function snapshotInputs(
  ctx: RequestContext,
  req: GenerateDraftRequest,
): Promise<EngineInput> {
  // Teachers visible under RLS. Fall back gracefully when canonical data is sparse.
  const { data: teachersRaw } = await ctx.db
    .schema("api_read")
    .from("v_teachers")
    .select("*")
    .limit(2000);

  const teachers: TeacherView[] = (teachersRaw ?? []).map((r: Record<string, unknown>) => ({
    id: String(r.person_id ?? r.id),
    displayName: String(r.display_name ?? ""),
    category: (r.category as string | null) ?? null,
    subject: (r.subject as string | null) ?? null,
    daySchedule: {},
  }));

  // Timetable slots for the target day. Optional — engine tolerates empty.
  let daySlots: SectionCellView[] = [];
  try {
    const { data: slotsRaw } = await ctx.db
      .schema("api_read")
      .from("v_timetable_slots_day")
      .select("*")
      .eq("session_id", req.session_id)
      .eq("day_label", req.day_label)
      .limit(5000);
    daySlots = (slotsRaw ?? []).map((s: Record<string, unknown>) => ({
      period: Number(s.period),
      rawClass: String(s.raw_class ?? ""),
      teacherId: String(s.teacher_id ?? ""),
      subject: (s.subject as string | null) ?? null,
    }));
  } catch (_) {
    daySlots = [];
  }

  // Weekly loads snapshot. Optional.
  let weeklyLoads: WeeklyLoadView[] = [];
  try {
    const { data: loadsRaw } = await ctx.db
      .schema("api_read")
      .from("v_weekly_load")
      .select("*")
      .eq("session_id", req.session_id)
      .limit(5000);
    weeklyLoads = (loadsRaw ?? []).map((l: Record<string, unknown>) => ({
      teacherId: String(l.teacher_id),
      periodsThisWeek: Number(l.periods ?? 0),
    }));
  } catch (_) {
    weeklyLoads = [];
  }

  return {
    tenantId: ctx.tenantId,
    sessionId: req.session_id,
    orgunitId: req.orgunit_id,
    arrangementDate: req.arrangement_date,
    dayLabel: req.day_label,
    periodCount: req.period_count,
    teachers,
    daySlots,
    absentees: req.absentees.map((a) => ({
      teacherId: a.teacher_id,
      kind: a.kind,
      customPeriods: a.custom_periods,
    })),
    weeklyLoads,
    seed: req.seed ?? `${req.session_id}:${req.arrangement_date}`,
    options: {
      weeklyCap: req.options?.weeklyCap ?? 36,
      overCapOverride: req.options?.overCapOverride ?? false,
      autoMerge: req.options?.autoMerge ?? false,
      suspendedClasses: req.options?.suspendedClasses ?? [],
    },
  };
}

export async function generateDraft(
  ctx: RequestContext,
  req: GenerateDraftRequest,
): Promise<GenerateDraftResponse> {
  if (!req.session_id || !req.arrangement_date || !req.day_label || !req.period_count) {
    throw new ContextError("ARRANGEMENT_INPUT_INVALID", { missing: "core fields" });
  }
  if (!Array.isArray(req.absentees)) {
    throw new ContextError("ARRANGEMENT_INPUT_INVALID", { field: "absentees" });
  }

  const input = await snapshotInputs(ctx, req);
  const inputCanon = canonicalJson(input);
  const inputHash = await sha256Hex(inputCanon);

  const { data: runId, error: beginErr } = await ctx.admin.schema("ops").rpc("begin_arrangement_run", {
    _session_id: input.sessionId,
    _orgunit_id: input.orgunitId,
    _arrangement_date: input.arrangementDate,
    _day_label: input.dayLabel,
    _period_count: input.periodCount,
    _seed: input.seed,
    _input_snapshot: JSON.parse(inputCanon),
    _input_hash: inputHash,
    _engine_version: ENGINE_VERSION,
    _correlation_id: ctx.correlationId,
    _actor_person_id: ctx.personId,
  });
  if (beginErr || !runId) {
    if ((beginErr?.code ?? "") === "55000") {
      throw new ContextError("ARRANGEMENT_SESSION_NOT_MUTABLE", { detail: beginErr?.message });
    }
    throw new ContextError("ARRANGEMENT_ENGINE_FAILURE", { detail: beginErr?.message });
  }

  let output;
  try {
    output = runEngine(input);
  } catch (e) {
    await recordAuditEvent(ctx, {
      event_type: "arrangement.draft.generate.failed",
      aggregate_type: "arrangement_run",
      aggregate_id: String(runId),
      action: "create",
      payload: { error: (e as Error).message, engine_version: ENGINE_VERSION },
    });
    throw new ContextError("ARRANGEMENT_ENGINE_FAILURE", { detail: (e as Error).message });
  }

  const outputCanon = canonicalJson({
    cells: output.cells,
    assignmentsByTeacher: output.assignmentsByTeacher,
    diagnostics: output.diagnostics,
  });
  const outputHash = await sha256Hex(outputCanon);

  const draftRows: unknown[] = output.cells.length > 0 ? [{
    title: `Draft arrangement — ${req.arrangement_date}`,
    notes: `${output.cells.length} cells (${output.diagnostics.vacantCount} vacant)`,
  }] : [];

  const { error: recErr } = await ctx.admin.schema("ops").rpc("record_arrangement_draft", {
    _run_id: runId,
    _cells: output.cells,
    _assignments: Object.entries(output.assignmentsByTeacher).map(([teacher_id, count]) => ({
      teacher_id, count,
    })),
    _output_hash: outputHash,
    _diagnostics: output.diagnostics,
    _draft_rows: draftRows,
  });
  if (recErr) {
    throw new ContextError("ARRANGEMENT_ENGINE_FAILURE", { detail: recErr.message });
  }

  await recordAuditEvent(ctx, {
    event_type: "arrangement.draft.generate",
    aggregate_type: "arrangement_run",
    aggregate_id: String(runId),
    action: "create",
    payload: {
      run_id: runId,
      session_id: input.sessionId,
      scheduled_for: input.arrangementDate,
      input_hash: inputHash,
      output_hash: outputHash,
      draft_count: draftRows.length,
      engine_version: ENGINE_VERSION,
      seed: input.seed,
      vacant_count: output.diagnostics.vacantCount,
      over_cap_count: output.diagnostics.overCapCount,
    },
  });

  return {
    run_id: String(runId),
    cell_count: output.cells.length,
    vacant_count: output.diagnostics.vacantCount,
    over_cap_count: output.diagnostics.overCapCount,
    engine_version: ENGINE_VERSION,
    output_hash: outputHash,
    diagnostics: output.diagnostics,
  };
}

export async function getRun(ctx: RequestContext, runId: string) {
  const { data, error } = await ctx.db
    .schema("api_read")
    .from("v_arrangement_run")
    .select("*")
    .eq("run_id", runId)
    .maybeSingle();
  if (error) throw new ContextError("ARRANGEMENT_ENGINE_FAILURE", { detail: error.message });
  if (!data) throw new ContextError("ARRANGEMENT_RUN_NOT_FOUND");
  await recordAuditEvent(ctx, {
    event_type: "arrangement.draft.read",
    aggregate_type: "arrangement_run",
    aggregate_id: runId,
    action: "read_sensitive",
    payload: { run_id: runId },
  });
  return data;
}

export async function listRuns(
  ctx: RequestContext,
  filters: { session_id?: string; arrangement_date?: string; limit?: number },
) {
  let q = ctx.db.schema("api_read").from("v_arrangement_run").select("*")
    .order("created_at", { ascending: false })
    .limit(Math.min(filters.limit ?? 50, 200));
  if (filters.session_id) q = q.eq("session_id", filters.session_id);
  if (filters.arrangement_date) q = q.eq("arrangement_date", filters.arrangement_date);
  const { data, error } = await q;
  if (error) throw new ContextError("ARRANGEMENT_ENGINE_FAILURE", { detail: error.message });
  await recordAuditEvent(ctx, {
    event_type: "arrangement.draft.read",
    aggregate_type: "arrangement_run",
    action: "read_sensitive",
    payload: { count: data?.length ?? 0, filters },
  });
  return data ?? [];
}
