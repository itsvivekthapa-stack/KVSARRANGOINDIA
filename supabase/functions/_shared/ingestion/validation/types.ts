// M5 — Deterministic validation gate: shared types.
// Pure module. No DB, no audit, no context imports. This is enforced by a
// static CI check (see rules/index.ts assertion).

export type Severity = "info" | "warning" | "error";

export interface Finding {
  candidateId: string;
  severity: Severity;
  ruleKey: string;
  detail?: Record<string, unknown>;
}

export interface CandidateView {
  id: string;
  batchId: string;
  tenantId: string;
  orgunitId: string;
  sessionId: string;
  candidateSchemaVersion: string;
  candidateType: string;
  externalKey: string | null;
  payload: Record<string, unknown>;
  provenance: Record<string, unknown>;
  confidence: number | null;
}

export interface RuleContext {
  tenantId: string;
  sessionId: string;
  /** External keys already present in the *same batch*, for duplicate detection. */
  batchExternalKeys: Set<string>;
  /** Supported ingestion schema versions (from ingestion.supported_schema_versions). */
  supportedSchemaVersions: Set<string>;
}

/** Confidence warning threshold — informational only, never blocks acceptance. */
export const LOW_CONFIDENCE_THRESHOLD = 0.6;

/** A pure validation rule. MUST NOT touch the database or perform side effects. */
export type Rule = (candidate: CandidateView, ctx: RuleContext) => Finding[];
