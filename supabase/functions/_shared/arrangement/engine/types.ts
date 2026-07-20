// M6 — Arrangement engine pure types.
// PURE MODULE. Do not import supabase-js, context, audit, Deno.*, fetch, or crypto.randomUUID.

export const ENGINE_VERSION = "m6.0.0";

export interface TeacherView {
  id: string;
  displayName: string;
  category: string | null;       // e.g. "PGT" | "TGT" | "PRT"
  subject: string | null;
  /** For each period (1..N) on the target day, the raw cell label. Empty string = free. */
  daySchedule: Record<number, string>;
}

export interface SectionCellView {
  period: number;
  rawClass: string;
  teacherId: string;
  subject: string | null;
}

export type AbsenceKind = "FULL" | "FIRST_HALF" | "SECOND_HALF" | "CUSTOM";

export interface AbsenteeView {
  teacherId: string;
  kind: AbsenceKind;
  customPeriods?: number[];
}

export interface WeeklyLoadView {
  teacherId: string;
  periodsThisWeek: number;
}

export interface EngineInput {
  tenantId: string;
  sessionId: string;
  orgunitId: string;
  arrangementDate: string;   // ISO YYYY-MM-DD
  dayLabel: string;          // e.g. "MON" ... "SAT"
  periodCount: number;
  teachers: TeacherView[];
  daySlots: SectionCellView[];
  absentees: AbsenteeView[];
  weeklyLoads: WeeklyLoadView[];
  seed: string;
  options: {
    weeklyCap: number;
    overCapOverride: boolean;
    autoMerge: boolean;
    suspendedClasses: string[];
  };
}

export interface AssignedCell {
  period: number;
  rawClass: string;
  absentTeacherId: string;
  substituteTeacherId: string | null;
  fallback: "SELF_STUDY" | "VACANT" | null;
  overCap: boolean;
  ruleTrace: string[];
}

export interface EngineDiagnostics {
  vacantCount: number;
  overCapCount: number;
  ruleCounts: Record<string, number>;
  warnings: string[];
}

export interface EngineOutput {
  cells: AssignedCell[];
  assignmentsByTeacher: Record<string, number>;
  diagnostics: EngineDiagnostics;
  trace: Array<Record<string, unknown>>;
}

export interface RuleEnv {
  input: EngineInput;
  rng: () => number;                  // seeded, deterministic
  now: () => string;                  // ISO string, injected
  freeTeachersAt: (period: number) => Set<string>;
  assignedPerPeriod: Map<number, Set<string>>;
  weekly: Map<string, number>;
  addTrace: (entry: Record<string, unknown>) => void;
}

export interface Candidate {
  teacherId: string;
  score: number;
  reasons: string[];
}
