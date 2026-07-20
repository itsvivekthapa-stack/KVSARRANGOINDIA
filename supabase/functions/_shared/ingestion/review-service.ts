// M5 — Ingestion Review & Confirmation service layer.
// Owns validation-gate orchestration, review dispatch, promotion, and audit.
// Edge Functions stay thin controllers. All privileged writes go through
// SECURITY DEFINER RPCs in the `ingestion` schema.

import type { RequestContext } from "../context.ts";
import { ContextError } from "../errors.ts";
import { recordAuditEvent } from "../audit.ts";
import { runValidation } from "./validation/runner.ts";
import type { CandidateView, Finding } from "./validation/types.ts";

// -----------------------------------------------------------------------------
// Batch validation
// -----------------------------------------------------------------------------

export interface ValidateBatchResult {
  batchId: string;
  findingsInserted: number;
  candidatesTouched: number;
  validated: number;
  invalid: number;
}

export async function validateBatch(
  ctx: RequestContext, batchId: string,
): Promise<ValidateBatchResult> {
  // 1. Load batch (RLS via caller client — cross-tenant is invisible).
  const { data: batch, error: bErr } = await ctx.db.schema("ingestion")
    .from("batches")
    .select("id, tenant_id, orgunit_id, session_id, candidate_schema_version")
    .eq("id", batchId).maybeSingle();
  if (bErr) throw new ContextError("INTERNAL", { where: "batch_lookup", hint: bErr.message });
  if (!batch) throw new ContextError("INGESTION_BATCH_NOT_FOUND", { batch_id: batchId });

  // 2. Load candidates in 'new' state.
  const { data: rows, error: cErr } = await ctx.db.schema("ingestion")
    .from("candidates")
    .select("id, batch_id, tenant_id, orgunit_id, session_id, candidate_schema_version, candidate_type, external_key, payload, provenance, confidence")
    .eq("batch_id", batchId).eq("state", "new");
  if (cErr) throw new ContextError("INTERNAL", { where: "candidates_lookup", hint: cErr.message });
  if (!rows || rows.length === 0) {
    throw new ContextError("INGESTION_BATCH_NOT_VALIDATABLE", { batch_id: batchId });
  }

  // 3. Load supported schema versions (single small table).
  const { data: vers, error: vErr } = await ctx.admin.schema("ingestion")
    .from("supported_schema_versions")
    .select("version, status").eq("status", "supported");
  if (vErr) throw new ContextError("INTERNAL", { where: "supported_versions", hint: vErr.message });
  const supportedVersions = (vers ?? []).map((r: { version: string }) => r.version);

  // 4. Run deterministic gate (pure).
  const candidates: CandidateView[] = rows.map((r) => ({
    id: r.id, batchId: r.batch_id,
    tenantId: r.tenant_id, orgunitId: r.orgunit_id, sessionId: r.session_id,
    candidateSchemaVersion: r.candidate_schema_version,
    candidateType: r.candidate_type,
    externalKey: r.external_key ?? null,
    payload: r.payload ?? {},
    provenance: r.provenance ?? {},
    confidence: r.confidence ?? null,
  }));
  const findings: Finding[] = runValidation({
    tenantId: batch.tenant_id,
    sessionId: batch.session_id,
    candidates,
    supportedSchemaVersions: supportedVersions,
  });

  // 5. Persist via SECURITY DEFINER RPC (idempotent).
  const findingsJson = findings.map((f) => ({
    candidate_id: f.candidateId,
    severity: f.severity,
    rule_key: f.ruleKey,
    detail: f.detail ?? {},
  }));
  const { data: rpc, error: rErr } = await ctx.admin.schema("ingestion")
    .rpc("record_findings_batch", { _batch_id: batchId, _findings: findingsJson });
  if (rErr) throw new ContextError("INTERNAL", { where: "record_findings_batch", hint: rErr.message });
  const result = rpc as {
    batch_id: string; findings_inserted: number; candidates_touched: number;
    validated: number; invalid: number;
  };

  await recordAuditEvent(ctx, {
    event_type: "ingestion.validate",
    aggregate_type: "ingestion.batch",
    aggregate_id: batchId,
    action: "update",
    payload: {
      findings_inserted: result.findings_inserted,
      validated: result.validated,
      invalid: result.invalid,
      rules_run: findings.length,
    },
  });

  return {
    batchId,
    findingsInserted: result.findings_inserted,
    candidatesTouched: result.candidates_touched,
    validated: result.validated,
    invalid: result.invalid,
  };
}

// -----------------------------------------------------------------------------
// Review decision
// -----------------------------------------------------------------------------

export type ReviewAction = "accepted" | "rejected" | "corrected";

export interface ReviewInput {
  candidateId: string;
  action: ReviewAction;
  reasonCode?: string | null;
  correctionPayload?: Record<string, unknown> | null;
}

export interface ReviewResult {
  reviewActionId: string;
  candidateId: string;
  action: ReviewAction;
}

export async function reviewDecide(
  ctx: RequestContext, input: ReviewInput,
): Promise<ReviewResult> {
  if (input.action === "corrected" && !input.correctionPayload) {
    throw new ContextError("INGESTION_CORRECTION_REQUIRED");
  }

  // Fetch candidate scope so we can insert the review with matching fields.
  const { data: cand, error: cErr } = await ctx.db.schema("ingestion")
    .from("candidates")
    .select("id, tenant_id, orgunit_id, session_id, batch_id, state")
    .eq("id", input.candidateId).maybeSingle();
  if (cErr) throw new ContextError("INTERNAL", { where: "candidate_lookup", hint: cErr.message });
  if (!cand) throw new ContextError("INGESTION_CANDIDATE_NOT_FOUND", { id: input.candidateId });

  if (!["validated", "invalid"].includes(cand.state)) {
    throw new ContextError("INGESTION_CANDIDATE_NOT_REVIEWABLE", { state: cand.state });
  }
  if (input.action === "accepted" && cand.state === "invalid") {
    // fast-fail message; the trigger enforces the same
    throw new ContextError("INGESTION_CANDIDATE_HAS_ERRORS");
  }

  const insertRow = {
    candidate_id: cand.id,
    batch_id: cand.batch_id,
    tenant_id: cand.tenant_id,
    orgunit_id: cand.orgunit_id,
    session_id: cand.session_id,
    action: input.action,
    reviewer_person_id: ctx.personId,
    correction_payload: input.correctionPayload ?? null,
    reason_code: input.reasonCode ?? null,
    correlation_id: ctx.correlationId,
  };

  const { data: ins, error: iErr } = await ctx.admin.schema("ingestion")
    .from("review_actions")
    .insert(insertRow)
    .select("id").maybeSingle();

  if (iErr) {
    // Map DB signals to typed API errors.
    const msg = (iErr.message ?? "").toLowerCase();
    if (msg.includes("ux_review_one_per_candidate") || iErr.code === "23505") {
      throw new ContextError("INGESTION_ALREADY_REVIEWED", { candidate_id: cand.id });
    }
    if (msg.includes("unresolved error")) {
      throw new ContextError("INGESTION_CANDIDATE_HAS_ERRORS");
    }
    if (msg.includes("reviewable state")) {
      throw new ContextError("INGESTION_CANDIDATE_NOT_REVIEWABLE");
    }
    throw new ContextError("INTERNAL", { where: "review_actions.insert", hint: iErr.message });
  }
  const reviewActionId = ins?.id as string;

  // Reflect the decision on the candidate itself for cheap list-view filtering.
  const nextState = input.action === "rejected" ? "rejected" : "accepted";
  const { error: upErr } = await ctx.admin.schema("ingestion")
    .from("candidates").update({ state: nextState }).eq("id", cand.id);
  if (upErr) throw new ContextError("INTERNAL", { where: "candidates.update_state", hint: upErr.message });

  await recordAuditEvent(ctx, {
    event_type: "ingestion.review",
    aggregate_type: "ingestion.candidate",
    aggregate_id: cand.id,
    action: input.action === "accepted" ? "confirm" : input.action === "rejected" ? "deny" : "update",
    payload: {
      action: input.action,
      reason_code: input.reasonCode ?? null,
      review_action_id: reviewActionId,
    },
  });

  return { reviewActionId, candidateId: cand.id, action: input.action };
}

// -----------------------------------------------------------------------------
// Promotion
// -----------------------------------------------------------------------------

export interface PromoteResult {
  candidateId: string;
  canonicalSchema: string;
  canonicalTable: string;
  canonicalId: string;
  idempotentHit: boolean;
}

export async function promoteCandidate(
  ctx: RequestContext, candidateId: string,
): Promise<PromoteResult> {
  // Cross-tenant guard via caller client first (RLS-enforced).
  const { data: cand, error: cErr } = await ctx.db.schema("ingestion")
    .from("candidates").select("id, tenant_id, candidate_type, state")
    .eq("id", candidateId).maybeSingle();
  if (cErr) throw new ContextError("INTERNAL", { where: "candidate_lookup", hint: cErr.message });
  if (!cand) throw new ContextError("INGESTION_CANDIDATE_NOT_FOUND", { id: candidateId });

  const { data: rpc, error: rErr } = await ctx.admin.schema("ingestion")
    .rpc("promote_candidate", { _candidate_id: candidateId, _actor: ctx.personId });
  if (rErr) {
    const msg = (rErr.message ?? "").toLowerCase();
    if (msg.includes("promotion unsupported")) {
      throw new ContextError("INGESTION_PROMOTION_UNSUPPORTED", { candidate_type: cand.candidate_type });
    }
    if (msg.includes("no review action") || msg.includes("not accepted")) {
      throw new ContextError("INGESTION_CANDIDATE_NOT_ACCEPTED", { candidate_id: candidateId });
    }
    if (msg.includes("session state") && msg.includes("not mutable")) {
      throw new ContextError("INGESTION_SESSION_NOT_MUTABLE");
    }
    throw new ContextError("INTERNAL", { where: "promote_candidate", hint: rErr.message });
  }
  const row = Array.isArray(rpc) ? rpc[0] : rpc;
  if (!row) throw new ContextError("INTERNAL", { where: "promote_candidate.empty" });

  await recordAuditEvent(ctx, {
    event_type: "ingestion.promote",
    aggregate_type: "ingestion.candidate",
    aggregate_id: candidateId,
    action: row.idempotent_hit ? "read_sensitive" : "create",
    payload: {
      candidate_type: cand.candidate_type,
      canonical_schema: row.canonical_schema,
      canonical_table: row.canonical_table,
      canonical_id: row.canonical_id,
      idempotent_hit: row.idempotent_hit,
    },
  });

  return {
    candidateId,
    canonicalSchema: row.canonical_schema,
    canonicalTable: row.canonical_table,
    canonicalId: row.canonical_id,
    idempotentHit: row.idempotent_hit,
  };
}

// -----------------------------------------------------------------------------
// Batch summary
// -----------------------------------------------------------------------------

export async function getBatchSummary(ctx: RequestContext, batchId: string) {
  const { data, error } = await ctx.db.schema("api_read" as never)
    .from("v_ingestion_batch_summary")
    .select("*").eq("batch_id", batchId).maybeSingle();
  if (error) throw new ContextError("INTERNAL", { where: "batch_summary", hint: error.message });
  if (!data) throw new ContextError("INGESTION_BATCH_NOT_FOUND", { batch_id: batchId });
  return data;
}
