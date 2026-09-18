import type { Rule } from "../types.ts";
import { commonRules, externalKeyUniqueWithinBatch, requiredFields } from "./common.ts";

export const subjectRules: Rule[] = [
  requiredFields(["code", "display_name"]),
  externalKeyUniqueWithinBatch,
  ...commonRules,
];
