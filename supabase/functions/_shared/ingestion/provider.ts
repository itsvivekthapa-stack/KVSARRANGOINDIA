// M4 — Frozen IngestionProvider adapter contract (ADR-017).
//
// Adapters are pure translation layers. They MUST NOT query or write the
// database, MUST NOT resolve auth or tenant, MUST NOT emit audit events,
// and MUST NOT mutate candidate data after normalization. Their only
// responsibility is:  Input → Provider → Normalized ParseResult.

export type ArtifactKind = "timetable" | "roster" | "leave_notice" | "cca_roster";
export type SourceKind = "xlsx" | "csv" | "pdf" | "image" | "other";

/** Split provider identity — never a single overloaded string (ADR-017 §3.1). */
export interface ProviderIdentity {
  provider: string;       // upstream vendor, e.g. "google", "openai", "anthropic"
  gateway: string;        // routing layer, e.g. "lovable-ai-gateway"
  modelId: string;        // e.g. "google/gemini-3-flash-preview"
  adapterVersion: string; // adapter code semver, independent of model version
}

export interface ParseRequest {
  correlationId: string;
  /** Immutable idempotency key minted by the Ingestion service (ADR-017 §3.4). */
  ingestionRequestId: string;
  tenantId: string;
  /** Short-lived signed URL for the artifact (adapter fetches on demand). */
  artifactUrl: string;
  artifactKind: ArtifactKind;
  sourceKind: SourceKind;
  hints?: Record<string, string>;
  /** Adapter-level timeout budget in ms. Sourced from platform config. */
  timeoutMs: number;
}

export interface AdapterWarning {
  code: string;
  message: string;
  path?: string;
}

/** Candidate shape emitted by adapters. Matches ingestion.candidates columns. */
export interface NormalizedCandidate {
  candidateType: "teacher" | "subject" | "room" | "section" | "timetable_slot" | "person_role" | "other";
  externalKey?: string | null;
  payload: Record<string, unknown>;
  /** Per-candidate confidence, 0..1, informational only (ADR-013). */
  confidence?: number | null;
}

export type AdapterOutcome =
  | "success"
  | "empty"
  | "timeout"
  | "unavailable"
  | "rate_limited"
  | "malformed";

export interface ParseResult {
  identity: ProviderIdentity;
  outcome: AdapterOutcome;
  latencyMs: number;
  /** Storage reference (bucket/path) to the raw provider response for forensics. */
  rawResponseRef: string | null;
  candidates: NormalizedCandidate[];
  confidenceOverall?: number | null;
  warnings: AdapterWarning[];
}

export interface IngestionProvider {
  readonly identity: ProviderIdentity;
  parse(input: ParseRequest): Promise<ParseResult>;
}
