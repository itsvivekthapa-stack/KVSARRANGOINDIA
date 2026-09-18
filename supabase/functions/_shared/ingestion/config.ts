// M4 — Ingestion platform configuration.
// Validated at cold-start so misconfiguration fails fast (ADR-017 §3.5).
// Timeout, provider, model, gateway are configuration — never hardcoded constants.

import { ContextError } from "../errors.ts";
import { createLovableGatewayAdapter } from "./lovable-gateway-adapter.ts";
import type { IngestionProvider } from "./provider.ts";

export interface IngestionConfig {
  provider: IngestionProvider;
  timeoutMs: number;
  candidateSchemaVersion: string;
  storageBucket: string;
  uploadTtlSeconds: number;
  downloadTtlSeconds: number;
}

let cached: IngestionConfig | null = null;

function readIntEnv(name: string, fallback: number): number {
  const raw = Deno.env.get(name);
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) {
    throw new ContextError("INGESTION_CONFIG_INVALID", { env: name, value: raw });
  }
  return n;
}

/**
 * Resolve and validate ingestion configuration.
 * Called at first request; result is cached for the life of the isolate.
 * Any missing/invalid config throws INGESTION_CONFIG_INVALID and prevents
 * the request from proceeding (fail-fast; no partial serving).
 */
export function getIngestionConfig(): IngestionConfig {
  if (cached) return cached;

  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) {
    throw new ContextError("INGESTION_CONFIG_INVALID", { missing: "LOVABLE_API_KEY" });
  }

  const modelId = Deno.env.get("INGESTION_MODEL_ID") ?? "google/gemini-3-flash-preview";
  const providerName = Deno.env.get("INGESTION_PROVIDER_NAME") ?? "google";
  const gateway = Deno.env.get("INGESTION_GATEWAY") ?? "lovable-ai-gateway";
  const timeoutMs = readIntEnv("INGESTION_TIMEOUT_MS", 30_000);
  const candidateSchemaVersion = Deno.env.get("INGESTION_CANDIDATE_SCHEMA_VERSION") ?? "1.0.0";
  const storageBucket = Deno.env.get("INGESTION_STORAGE_BUCKET") ?? "ingestion";
  const uploadTtlSeconds = readIntEnv("INGESTION_UPLOAD_TTL_SECONDS", 900);
  const downloadTtlSeconds = readIntEnv("INGESTION_DOWNLOAD_TTL_SECONDS", 300);

  const provider = createLovableGatewayAdapter({
    apiKey, modelId, gateway, provider: providerName,
  });

  cached = {
    provider, timeoutMs, candidateSchemaVersion,
    storageBucket, uploadTtlSeconds, downloadTtlSeconds,
  };
  return cached;
}
