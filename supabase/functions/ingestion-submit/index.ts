// M4 — POST /ingestion-submit
// Dispatches artifact through the IngestionProvider adapter, persists candidates,
// records audit. Idempotent on ingestion_request_id.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { assertUuid, readJson } from "../_shared/session.ts";
import { ContextError } from "../_shared/errors.ts";
import { submit } from "../_shared/ingestion/service.ts";
import type { ArtifactKind, SourceKind } from "../_shared/ingestion/provider.ts";

const ARTIFACT_KINDS: ArtifactKind[] = ["timetable", "roster", "leave_notice", "cca_roster"];
const SOURCE_KINDS: SourceKind[] = ["xlsx", "csv", "pdf", "image", "other"];

Deno.serve(withContext(
  {
    endpoint: "ingestion-submit",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["ingestion.artifact.submit"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const ingestionRequestId = assertUuid(body.ingestion_request_id, "ingestion_request_id");
    const orgunitId = assertUuid(body.orgunit_id, "orgunit_id");
    const artifactPath = body.artifact_path;
    const artifactKind = body.artifact_kind;
    const sourceKind = body.source_kind;
    const hints = body.hints;

    if (typeof artifactPath !== "string" || !artifactPath.length) {
      throw new ContextError("INVALID_INPUT", { field: "artifact_path" });
    }
    if (!ARTIFACT_KINDS.includes(artifactKind as ArtifactKind)) {
      throw new ContextError("INVALID_INPUT", { field: "artifact_kind" });
    }
    if (!SOURCE_KINDS.includes(sourceKind as SourceKind)) {
      throw new ContextError("INVALID_INPUT", { field: "source_kind" });
    }
    if (hints !== undefined && (typeof hints !== "object" || hints === null || Array.isArray(hints))) {
      throw new ContextError("INVALID_INPUT", { field: "hints" });
    }

    const result = await submit(ctx, {
      ingestionRequestId,
      artifactPath,
      artifactKind: artifactKind as ArtifactKind,
      sourceKind: sourceKind as SourceKind,
      orgunitId,
      hints: hints as Record<string, string> | undefined,
    });

    return jsonResponse({
      batch_id: result.batchId,
      ingestion_request_id: result.ingestionRequestId,
      duplicate: result.duplicate,
      outcome: result.outcome,
      candidate_ids: result.candidateIds,
      provider: result.provider,
      gateway: result.gateway,
      model_id: result.modelId,
      adapter_version: result.adapterVersion,
      latency_ms: result.latencyMs,
      raw_response_ref: result.rawResponseRef,
    });
  },
));
