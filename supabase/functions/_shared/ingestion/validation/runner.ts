// Pure runner. Applies the rule chain for each candidate in a batch and
// returns Finding[]. Deterministic and side-effect free.

import type { CandidateView, Finding, RuleContext } from "./types.ts";
import { rulesByType } from "./rules/index.ts";

export interface RunnerInput {
  tenantId: string;
  sessionId: string;
  candidates: CandidateView[];
  supportedSchemaVersions: string[];
}

export function runValidation(input: RunnerInput): Finding[] {
  // Precompute duplicate external keys within the batch.
  const seen = new Map<string, number>();
  for (const c of input.candidates) {
    if (c.externalKey) {
      seen.set(c.externalKey, (seen.get(c.externalKey) ?? 0) + 1);
    }
  }
  const dupSet = new Set<string>();
  for (const [k, n] of seen.entries()) {
    if (n > 1) dupSet.add(`__dup:${k}`);
  }

  const ctx: RuleContext = {
    tenantId: input.tenantId,
    sessionId: input.sessionId,
    batchExternalKeys: dupSet,
    supportedSchemaVersions: new Set(input.supportedSchemaVersions),
  };

  const findings: Finding[] = [];
  for (const cand of input.candidates) {
    const chain = rulesByType[cand.candidateType] ?? rulesByType.other;
    for (const rule of chain) {
      findings.push(...rule(cand, ctx));
    }
  }
  return findings;
}
