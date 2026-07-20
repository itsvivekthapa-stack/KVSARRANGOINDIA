// Rule registry. Pure module.
// STATIC ISOLATION: files under this directory MUST NOT import supabase-js,
// ../../service.ts, ../../../context.ts, or ../../../audit.ts.

import type { RuleEnv, SectionCellView } from "../types.ts";
import { pgtSeniorGate } from "./pgt-senior-gate.ts";
import { satCcaPool } from "./sat-cca-pool.ts";
import { teacherFallback } from "./teacher-fallback.ts";
import { bareCla } from "./bare-cla.ts";
import { mergeLimits } from "./merge-limits.ts";

export interface RuleContext {
  env: RuleEnv;
  slot: SectionCellView;
  absentTeacherId: string;
  candidates: Set<string>;
}
export interface RuleOutcome {
  candidates: Set<string>;
  trace?: string;
}
export interface EngineRule {
  key: string;
  apply(ctx: RuleContext): RuleOutcome;
}

export const rules: EngineRule[] = [
  pgtSeniorGate,
  satCcaPool,
  teacherFallback,
  bareCla,
  mergeLimits,
];
