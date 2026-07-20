import type { Rule } from "../types.ts";
import { commonRules, externalKeyUniqueWithinBatch, requiredFields } from "./common.ts";

export const teacherRules: Rule[] = [
  requiredFields(["display_name"]),
  externalKeyUniqueWithinBatch,
  ...commonRules,
];
