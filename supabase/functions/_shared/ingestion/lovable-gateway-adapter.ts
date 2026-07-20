// M4 — Default IngestionProvider adapter.
// Calls the Lovable AI Gateway via the AI SDK to normalize a fetched artifact
// into IngestionCandidate proposals. Stateless: no DB, no auth, no tenant lookup.

import { createLovableAiGatewayProvider } from "../ai-gateway.ts";
import { generateText, NoObjectGeneratedError, Output } from "npm:ai@5.0.11";
import { z } from "npm:zod@3.23.8";

import type {
  IngestionProvider,
  ParseRequest,
  ParseResult,
  ProviderIdentity,
} from "./provider.ts";

const ADAPTER_VERSION = "1.0.0";
const MAX_ARTIFACT_BYTES = 2 * 1024 * 1024; // 2 MiB defensive cap; large binaries not supported in M4.

const CandidateSchema = z.object({
  candidate_type: z.enum([
    "teacher", "subject", "room", "section", "timetable_slot", "person_role", "other",
  ]),
  external_key: z.string().nullable(),
  payload: z.record(z.unknown()),
  confidence: z.number().nullable(),
});

const ExtractionSchema = z.object({
  candidates: z.array(CandidateSchema),
  overall_confidence: z.number().nullable(),
});

function systemPromptFor(kind: ParseRequest["artifactKind"]): string {
  return [
    "You are an ingestion extractor for a school arrangement system.",
    `The artifact is of kind: ${kind}.`,
    "Return a list of normalized candidates matching the provided schema.",
    "Do NOT invent data that is not present. If unsure, return an empty candidates array.",
    "Every candidate must have a candidate_type from the fixed enum.",
    "confidence: 0..1, informational only. overall_confidence: 0..1 or null.",
    "You are proposing candidates for human review. You never make decisions.",
  ].join(" ");
}

export function createLovableGatewayAdapter(config: {
  apiKey: string;
  modelId: string;   // e.g. "google/gemini-3-flash-preview"
  gateway: string;   // "lovable-ai-gateway"
  provider: string;  // "google" | "openai" | "anthropic"
}): IngestionProvider {
  const identity: ProviderIdentity = {
    provider: config.provider,
    gateway: config.gateway,
    modelId: config.modelId,
    adapterVersion: ADAPTER_VERSION,
  };

  return {
    identity,
    async parse(input: ParseRequest): Promise<ParseResult> {
      const started = Date.now();
      const warnings: ParseResult["warnings"] = [];

      // 1. Fetch the artifact via the signed URL. Adapter is stateless: no
      // storage client, just HTTP.
      let artifactText: string;
      try {
        const controller = new AbortController();
        const fetchTimer = setTimeout(() => controller.abort(), input.timeoutMs);
        const resp = await fetch(input.artifactUrl, { signal: controller.signal });
        clearTimeout(fetchTimer);
        if (!resp.ok) {
          return {
            identity,
            outcome: "unavailable",
            latencyMs: Date.now() - started,
            rawResponseRef: null,
            candidates: [],
            warnings: [{ code: "artifact_fetch_failed", message: `HTTP ${resp.status}` }],
          };
        }
        const buf = await resp.arrayBuffer();
        if (buf.byteLength > MAX_ARTIFACT_BYTES) {
          warnings.push({ code: "artifact_truncated", message: `Artifact ${buf.byteLength}B exceeds cap; truncated.` });
        }
        artifactText = new TextDecoder("utf-8", { fatal: false })
          .decode(buf.slice(0, MAX_ARTIFACT_BYTES));
      } catch (err) {
        return {
          identity,
          outcome: (err as Error)?.name === "AbortError" ? "timeout" : "unavailable",
          latencyMs: Date.now() - started,
          rawResponseRef: null,
          candidates: [],
          warnings: [{ code: "artifact_fetch_error", message: (err as Error)?.message ?? String(err) }],
        };
      }

      // 2. Call the gateway with a bounded timeout.
      const gateway = createLovableAiGatewayProvider(config.apiKey);
      const model = gateway(config.modelId);

      const modelController = new AbortController();
      const modelTimer = setTimeout(() => modelController.abort(), input.timeoutMs);

      try {
        const { output, text } = await generateText({
          model,
          abortSignal: modelController.signal,
          system: systemPromptFor(input.artifactKind),
          prompt: [
            `Ingestion request id: ${input.ingestionRequestId}`,
            `Correlation id: ${input.correlationId}`,
            `Source kind: ${input.sourceKind}`,
            "Artifact content follows between <artifact> tags. Extract candidates.",
            `<artifact>\n${artifactText}\n</artifact>`,
          ].join("\n"),
          output: Output.object({ schema: ExtractionSchema }),
        });
        clearTimeout(modelTimer);

        const candidates = output.candidates.map((c) => ({
          candidateType: c.candidate_type,
          externalKey: c.external_key,
          payload: c.payload,
          confidence: c.confidence,
        }));

        return {
          identity,
          outcome: candidates.length === 0 ? "empty" : "success",
          latencyMs: Date.now() - started,
          rawResponseRef: null, // service records rawResponseRef itself when it persists response text
          candidates,
          confidenceOverall: output.overall_confidence ?? null,
          warnings,
          // deno-lint-ignore no-explicit-any
          rawText: text as any,
        } as ParseResult & { rawText: string };
      } catch (err) {
        clearTimeout(modelTimer);
        if (NoObjectGeneratedError.isInstance(err)) {
          return {
            identity,
            outcome: "malformed",
            latencyMs: Date.now() - started,
            rawResponseRef: null,
            candidates: [],
            warnings: [{ code: "no_object_generated", message: err.message }],
            // deno-lint-ignore no-explicit-any
            rawText: (err as any).text ?? null,
          } as ParseResult;
        }
        const msg = (err as Error)?.message ?? String(err);
        const status = (err as { statusCode?: number }).statusCode;
        let outcome: ParseResult["outcome"] = "unavailable";
        if ((err as Error)?.name === "AbortError") outcome = "timeout";
        else if (status === 429 || /rate.?limit/i.test(msg)) outcome = "rate_limited";
        else if (status === 402) outcome = "unavailable";
        return {
          identity,
          outcome,
          latencyMs: Date.now() - started,
          rawResponseRef: null,
          candidates: [],
          warnings: [{ code: "provider_error", message: msg }],
        };
      }
    },
  };
}
