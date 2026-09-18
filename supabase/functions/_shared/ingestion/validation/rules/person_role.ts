import type { CandidateView, Finding, Rule } from "../types.ts";
import { commonRules, requiredFields } from "./common.ts";

const effectiveDates: Rule = (c: CandidateView): Finding[] => {
  const from = c.payload["valid_from"];
  const to = c.payload["valid_to"];
  if (typeof from !== "string" || !from) {
    return [{
      candidateId: c.id,
      severity: "error",
      ruleKey: "person-role-effective-dates",
      detail: { field: "valid_from" },
    }];
  }
  if (to && typeof to === "string" && to <= from) {
    return [{
      candidateId: c.id,
      severity: "error",
      ruleKey: "person-role-effective-dates",
      detail: { valid_from: from, valid_to: to },
    }];
  }
  return [];
};

export const personRoleRules: Rule[] = [
  requiredFields(["person_id", "role_key", "valid_from"]),
  effectiveDates,
  ...commonRules,
];
