// M4 — POST /ingestion-upload-init
// Mints a signed upload target + immutable ingestion_request_id.

import { withContext, jsonResponse } from "../_shared/context.ts";
import { readJson } from "../_shared/session.ts";
import { ContextError } from "../_shared/errors.ts";
import { initUpload } from "../_shared/ingestion/service.ts";
import type { ArtifactKind, SourceKind } from "../_shared/ingestion/provider.ts";

const ARTIFACT_KINDS: ArtifactKind[] = ["timetable", "roster", "leave_notice", "cca_roster"];
const SOURCE_KINDS: SourceKind[] = ["xlsx", "csv", "pdf", "image", "other"];

Deno.serve(withContext(
  {
    endpoint: "ingestion-upload-init",
    methods: ["POST", "OPTIONS"],
    requireCapabilities: ["ingestion.artifact.upload"],
  },
  async (ctx, req) => {
    const body = await readJson(req);
    const artifactKind = body.artifact_kind;
    const sourceKind = body.source_kind;
    const filename = body.filename;
    if (!ARTIFACT_KINDS.includes(artifactKind as ArtifactKind)) {
      throw new ContextError("INVALID_INPUT", { field: "artifact_kind" });
    }
    if (!SOURCE_KINDS.includes(sourceKind as SourceKind)) {
      throw new ContextError("INVALID_INPUT", { field: "source_kind" });
    }
    if (typeof filename !== "string" || !filename.length || filename.length > 256) {
      throw new ContextError("INVALID_INPUT", { field: "filename" });
    }

    const result = await initUpload(ctx, {
      artifactKind: artifactKind as ArtifactKind,
      sourceKind: sourceKind as SourceKind,
      filename,
    });

    return jsonResponse({
      ingestion_request_id: result.ingestionRequestId,
      upload: {
        bucket: result.bucket,
        path: result.path,
        signed_url: result.uploadUrl,
        token: result.uploadToken,
        method: "PUT",
      },
    });
  },
));
