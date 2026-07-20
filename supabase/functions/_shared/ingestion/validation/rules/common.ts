// Common (all-type) rules for the deterministic validation gate. Pure.

import type { CandidateView, Finding, Rule, RuleContext } from "../types.ts";
import { LOW_CONFIDENCE_THRESHOLD } from "../types.ts";

export const schemaVersionSupported: Rule = (c, ctx) => {
  if (!ctx.supportedSchemaVersions.has(c.candidateSchemaVersion)) {
    return [{
      candidateId: c.id,
      severity: "error",
      ruleKey: "schema-version-supported",
      detail: { candidate_schema_version: c.candidateSchemaVersion },
    }];
  }
  return [];
};

export const confidenceBelowThreshold: Rule = (c) => {
  if (c.confidence !== null && c.confidence < LOW_CONFIDENCE_THRESHOLD) {
    return [{
      candidateId: c.id,
      severity: "warning",
      ruleKey: "confidence-below-threshold",
      detail: { confidence: c.confidence, threshold: LOW_CONFIDENCE_THRESHOLD },
    }];
  }
  return [];
};

export const sessionScopeConsistency: Rule = (c, ctx) => {
  const declared = c.payload["session_id"];
  if (typeof declared === "string" && declared && declared !== ctx.sessionId) {
    return [{
      candidateId: c.id,
      severity: "error",
      ruleKey: "session-scope-consistency",
      detail: { declared, expected: ctx.sessionId },
    }];
  }
  return [];
};

export function requiredFields(fields: string[]): Rule {
  return (c: CandidateView): Finding[] => {
    const missing = fields.filter((f) => {
      const v = c.payload[f];
      return v === undefined || v === null || (typeof v === "string" && v.trim() === "");
    });
    if (missing.length === 0) return [];
    return [{
      candidateId: c.id,
      severity: "error",
      ruleKey: "required-fields",
      detail: { missing },
    }];
  };
}

export const externalKeyUniqueWithinBatch: Rule = (c, ctx) => {
  const key = c.externalKey;
  if (!key) return [];
  // The runner passes a set already loaded with *all* external keys in the
  // batch; duplicate detection = "we've seen this key more than once".
  // The runner handles counting; here we only emit when this candidate is a dup.
  if (ctx.batchExternalKeys.has(`__dup:${key}`)) {
    return [{
      candidateId: c.id,
      severity: "error",
      ruleKey: "external-key-unique-within-batch",
      detail: { external_key: key },
    }];
  }
  return [];
};

export const commonRules: Rule[] = [
  schemaVersionSupported,
  confidenceBelowThreshold,
  sessionScopeConsistency,
];
