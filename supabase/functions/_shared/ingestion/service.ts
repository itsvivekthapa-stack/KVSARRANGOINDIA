// M4 — Ingestion service layer.
// Owns: idempotency, persistence via SECURITY DEFINER RPCs, adapter dispatch,
// raw-response persistence, audit emission. Endpoints stay thin.

import type { RequestContext } from "../context.ts";
import { ContextError } from "../errors.ts";
import { recordAuditEvent } from "../audit.ts";
import { getIngestionConfig } from "./config.ts";
import type { ArtifactKind, ParseResult, SourceKind } from "./provider.ts";

export interface SubmitInput {
  ingestionRequestId: string;
  artifactPath: string;   // storage object path inside the ingestion bucket
  artifactKind: ArtifactKind;
  sourceKind: SourceKind;
  orgunitId: string;
  hints?: Record<string, string>;
}

export interface SubmitResult {
  batchId: string;
  ingestionRequestId: string;
  duplicate: boolean;
  outcome: string;
  candidateIds: string[];
  provider: string;
  gateway: string;
  modelId: string;
  adapterVersion: string;
  latencyMs: number | null;
  rawResponseRef: string | null;
}

export async function initUpload(
  ctx: RequestContext,
  params: { artifactKind: ArtifactKind; sourceKind: SourceKind; filename: string },
): Promise<{ ingestionRequestId: string; bucket: string; path: string; uploadUrl: string; uploadToken: string }> {
  const cfg = getIngestionConfig();
  const ingestionRequestId = crypto.randomUUID();
  const safeName = params.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `artifacts/${ctx.tenantId}/${ingestionRequestId}/${safeName}`;

  const { data, error } = await ctx.admin.storage
    .from(cfg.storageBucket)
    .createSignedUploadUrl(path);
  if (error || !data) {
    throw new ContextError("INTERNAL", { where: "createSignedUploadUrl", hint: error?.message });
  }

  await recordAuditEvent(ctx, {
    event_type: "ingestion.upload_init",
    aggregate_type: "ingestion.batch",
    aggregate_id: null,
    action: "create",
    payload: {
      ingestion_request_id: ingestionRequestId,
      artifact_kind: params.artifactKind,
      source_kind: params.sourceKind,
      artifact_path: path,
    },
  });

  return {
    ingestionRequestId,
    bucket: cfg.storageBucket,
    path,
    uploadUrl: data.signedUrl,
    uploadToken: data.token,
  };
}

/**
 * Submit an artifact for ingestion. Idempotent on ingestion_request_id.
 */
export async function submit(ctx: RequestContext, input: SubmitInput): Promise<SubmitResult> {
  const cfg = getIngestionConfig();
  const identity = cfg.provider.identity;

  if (!ctx.sessionId) {
    throw new ContextError("CONTEXT_NO_ACTIVE_SESSION");
  }
  if (!ctx.orgunitScope.length) {
    // No orgunit access → can't attribute a candidate. Fail closed.
    throw new ContextError("CAPABILITY_DENIED", { reason: "no orgunit in scope" });
  }

  // 1. Confirm the artifact exists in the ingestion bucket for this tenant.
  //    Adapter fetches via signed URL, but existence check is cheap and keeps
  //    "missing artifact" out of provider latency budget.
  const expectedPrefix = `artifacts/${ctx.tenantId}/${input.ingestionRequestId}/`;
  if (!input.artifactPath.startsWith(expectedPrefix)) {
    throw new ContextError("INGESTION_REQUEST_INVALID", {
      reason: "artifact_path does not match ingestion_request_id + tenant scope",
    });
  }
  const dirPath = input.artifactPath.slice(0, input.artifactPath.lastIndexOf("/"));
  const fileName = input.artifactPath.slice(input.artifactPath.lastIndexOf("/") + 1);
  const { data: listData, error: listErr } = await ctx.admin.storage
    .from(cfg.storageBucket).list(dirPath, { limit: 100 });
  if (listErr) {
    throw new ContextError("INTERNAL", { where: "storage.list", hint: listErr.message });
  }
  if (!listData?.some((o) => o.name === fileName)) {
    throw new ContextError("INGESTION_ARTIFACT_MISSING", { path: input.artifactPath });
  }

  // 2. Idempotent batch intake.
  const source_uri = `storage://${cfg.storageBucket}/${input.artifactPath}`;
  const { data: beginData, error: beginErr } = await ctx.admin.schema("ingestion")
    .rpc("begin_batch", {
      _tenant_id: ctx.tenantId,
      _orgunit_id: input.orgunitId,
      _session_id: ctx.sessionId,
      _source_uri: source_uri,
      _source_kind: input.sourceKind,
      _artifact_kind: input.artifactKind,
      _provider: identity.provider,
      _provider_model: identity.modelId,
      _gateway: identity.gateway,
      _adapter_version: identity.adapterVersion,
      _candidate_schema_version: cfg.candidateSchemaVersion,
      _idempotency_key: input.ingestionRequestId,
      _correlation_id: ctx.correlationId,
      _submitted_by: ctx.personId,
    });
  if (beginErr) {
    throw new ContextError("INTERNAL", { where: "begin_batch", hint: beginErr.message });
  }
  const beginRow = Array.isArray(beginData) ? beginData[0] : beginData;
  const batchId = beginRow.batch_id as string;
  const duplicate = Boolean(beginRow.duplicate);

  if (duplicate) {
    // Return existing state without re-dispatching.
    const { data: existing, error: exErr } = await ctx.admin.schema("ingestion")
      .from("batches")
      .select("id, outcome, latency_ms, raw_response_ref, provider, provider_model, gateway, adapter_version")
      .eq("id", batchId).maybeSingle();
    if (exErr) throw new ContextError("INTERNAL", { where: "batch_lookup", hint: exErr.message });
    const { data: cands } = await ctx.admin.schema("ingestion")
      .from("candidates").select("id").eq("batch_id", batchId);

    await recordAuditEvent(ctx, {
      event_type: "ingestion.submit",
      aggregate_type: "ingestion.batch",
      aggregate_id: batchId,
      action: "create",
      payload: {
        op: "duplicate",
        ingestion_request_id: input.ingestionRequestId,
        provider: existing?.provider,
        gateway: existing?.gateway,
        model_id: existing?.provider_model,
        adapter_version: existing?.adapter_version,
        outcome: existing?.outcome,
      },
    });

    return {
      batchId,
      ingestionRequestId: input.ingestionRequestId,
      duplicate: true,
      outcome: existing?.outcome ?? "unknown",
      candidateIds: (cands ?? []).map((c: { id: string }) => c.id),
      provider: existing?.provider ?? identity.provider,
      gateway: existing?.gateway ?? identity.gateway,
      modelId: existing?.provider_model ?? identity.modelId,
      adapterVersion: existing?.adapter_version ?? identity.adapterVersion,
      latencyMs: existing?.latency_ms ?? null,
      rawResponseRef: existing?.raw_response_ref ?? null,
    };
  }

  // 3. Mint signed download URL for the adapter.
  const { data: signed, error: signErr } = await ctx.admin.storage
    .from(cfg.storageBucket)
    .createSignedUrl(input.artifactPath, cfg.downloadTtlSeconds);
  if (signErr || !signed) {
    throw new ContextError("INTERNAL", { where: "createSignedUrl", hint: signErr?.message });
  }

  // 4. Dispatch adapter.
  let parseResult: ParseResult;
  try {
    parseResult = await cfg.provider.parse({
      correlationId: ctx.correlationId,
      ingestionRequestId: input.ingestionRequestId,
      tenantId: ctx.tenantId,
      artifactUrl: signed.signedUrl,
      artifactKind: input.artifactKind,
      sourceKind: input.sourceKind,
      hints: input.hints,
      timeoutMs: cfg.timeoutMs,
    });
  } catch (err) {
    // Any uncaught adapter failure is recorded and surfaced as INTERNAL.
    await ctx.admin.schema("ingestion").rpc("mark_batch_outcome", {
      _batch_id: batchId, _outcome: "malformed", _raw_response_ref: null, _latency_ms: null,
    });
    await recordAuditEvent(ctx, {
      event_type: "ingestion.submit",
      aggregate_type: "ingestion.batch",
      aggregate_id: batchId,
      action: "create",
      payload: {
        ingestion_request_id: input.ingestionRequestId,
        provider: identity.provider, gateway: identity.gateway,
        model_id: identity.modelId, adapter_version: identity.adapterVersion,
        outcome: "malformed", error: (err as Error)?.message ?? String(err),
      },
    });
    throw new ContextError("INTERNAL", { where: "adapter.parse", hint: (err as Error)?.message });
  }

  // 5. Persist raw response for forensics (only if adapter produced any text).
  const rawText = (parseResult as ParseResult & { rawText?: string | null }).rawText;
  let rawResponseRef: string | null = parseResult.rawResponseRef;
  if (rawText) {
    const rawPath = `raw/${ctx.tenantId}/${input.ingestionRequestId}.json`;
    const body = JSON.stringify({
      ingestion_request_id: input.ingestionRequestId,
      correlation_id: ctx.correlationId,
      identity: parseResult.identity,
      outcome: parseResult.outcome,
      latency_ms: parseResult.latencyMs,
      warnings: parseResult.warnings,
      raw_text: rawText,
    });
    const { error: upErr } = await ctx.admin.storage
      .from(cfg.storageBucket)
      .upload(rawPath, new Blob([body], { type: "application/json" }), {
        upsert: true, contentType: "application/json",
      });
    if (!upErr) rawResponseRef = `storage://${cfg.storageBucket}/${rawPath}`;
  }

  // 6. Persist candidates (only on success).
  const candidateIds: string[] = [];
  if (parseResult.outcome === "success") {
    for (const cand of parseResult.candidates) {
      const { data: cid, error: cErr } = await ctx.admin.schema("ingestion")
        .rpc("record_candidate", {
          _batch_id: batchId,
          _candidate_type: cand.candidateType,
          _external_key: cand.externalKey ?? null,
          _payload: cand.payload,
          _provenance: {
            identity: parseResult.identity,
            ingestion_request_id: input.ingestionRequestId,
            correlation_id: ctx.correlationId,
            confidence_overall: parseResult.confidenceOverall ?? null,
            raw_response_ref: rawResponseRef,
            recorded_at: new Date().toISOString(),
          },
          _confidence: cand.confidence ?? null,
        });
      if (cErr) {
        throw new ContextError("INTERNAL", { where: "record_candidate", hint: cErr.message });
      }
      candidateIds.push(cid as string);
    }
  }

  // 7. Mark batch outcome (state stays 'pending' until validation gate in M5).
  const { error: markErr } = await ctx.admin.schema("ingestion").rpc("mark_batch_outcome", {
    _batch_id: batchId,
    _outcome: parseResult.outcome,
    _raw_response_ref: rawResponseRef,
    _latency_ms: parseResult.latencyMs,
  });
  if (markErr) throw new ContextError("INTERNAL", { where: "mark_batch_outcome", hint: markErr.message });

  // 8. Audit.
  await recordAuditEvent(ctx, {
    event_type: "ingestion.submit",
    aggregate_type: "ingestion.batch",
    aggregate_id: batchId,
    action: "create",
    payload: {
      ingestion_request_id: input.ingestionRequestId,
      provider: parseResult.identity.provider,
      gateway: parseResult.identity.gateway,
      model_id: parseResult.identity.modelId,
      adapter_version: parseResult.identity.adapterVersion,
      outcome: parseResult.outcome,
      latency_ms: parseResult.latencyMs,
      candidate_ids: candidateIds,
      raw_response_ref: rawResponseRef,
      warnings: parseResult.warnings,
    },
  });

  // 9. Map adapter outcome to API error where appropriate. success/empty return normally.
  if (parseResult.outcome === "timeout") throw new ContextError("INGESTION_PROVIDER_TIMEOUT");
  if (parseResult.outcome === "rate_limited") throw new ContextError("INGESTION_PROVIDER_RATE_LIMITED");
  if (parseResult.outcome === "unavailable") throw new ContextError("INGESTION_PROVIDER_UNAVAILABLE");
  if (parseResult.outcome === "malformed") throw new ContextError("INGESTION_PROVIDER_MALFORMED");

  return {
    batchId,
    ingestionRequestId: input.ingestionRequestId,
    duplicate: false,
    outcome: parseResult.outcome,
    candidateIds,
    provider: parseResult.identity.provider,
    gateway: parseResult.identity.gateway,
    modelId: parseResult.identity.modelId,
    adapterVersion: parseResult.identity.adapterVersion,
    latencyMs: parseResult.latencyMs,
    rawResponseRef,
  };
}

export async function getCandidate(ctx: RequestContext, id: string) {
  const { data, error } = await ctx.db.schema("ingestion")
    .from("candidates")
    .select("id, batch_id, tenant_id, orgunit_id, session_id, candidate_schema_version, candidate_type, external_key, payload, provenance, confidence, state, created_at, updated_at")
    .eq("id", id).maybeSingle();
  if (error) throw new ContextError("INTERNAL", { where: "candidate_lookup", hint: error.message });
  if (!data) throw new ContextError("INGESTION_CANDIDATE_NOT_FOUND", { id });
  // Defense in depth over RLS.
  if (data.tenant_id !== ctx.tenantId) {
    throw new ContextError("INGESTION_CANDIDATE_NOT_FOUND", { id });
  }
  return data;
}

export async function cancel(ctx: RequestContext, batchId: string): Promise<void> {
  const { error } = await ctx.admin.schema("ingestion").rpc("cancel_batch", {
    _batch_id: batchId, _tenant_id: ctx.tenantId,
  });
  if (error) {
    if (error.code === "22023") {
      throw new ContextError("INGESTION_BATCH_NOT_CANCELLABLE", { hint: error.message });
    }
    throw new ContextError("INTERNAL", { where: "cancel_batch", hint: error.message });
  }
  await recordAuditEvent(ctx, {
    event_type: "ingestion.cancel",
    aggregate_type: "ingestion.batch",
    aggregate_id: batchId,
    action: "update",
    payload: { op: "cancelled" },
  });
}
