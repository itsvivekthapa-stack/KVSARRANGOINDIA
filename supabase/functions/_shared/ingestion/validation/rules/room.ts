import type { Rule } from "../types.ts";
import { commonRules, externalKeyUniqueWithinBatch, requiredFields } from "./common.ts";

export const roomRules: Rule[] = [
  requiredFields(["code", "display_name"]),
  externalKeyUniqueWithinBatch,
  ...commonRules,
];
