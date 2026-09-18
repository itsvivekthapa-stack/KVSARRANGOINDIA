// Deterministic assignment loop. Pure module.

import type {
  AssignedCell,
  Candidate,
  EngineInput,
  EngineOutput,
  RuleEnv,
  TeacherView,
} from "../types.ts";
import { mulberry32, seedFromString } from "./seeded-rng.ts";
import { scoreCandidate } from "./scoring.ts";
import { rules } from "../rules/index.ts";

export function assign(input: EngineInput): EngineOutput {
  const rng = mulberry32(seedFromString(input.seed));
  const weekly = new Map<string, number>();
  for (const w of input.weeklyLoads) weekly.set(w.teacherId, w.periodsThisWeek);
  for (const t of input.teachers) if (!weekly.has(t.id)) weekly.set(t.id, 0);

  const assignedPerPeriod = new Map<number, Set<string>>();
  for (let p = 1; p <= input.periodCount; p++) assignedPerPeriod.set(p, new Set());

  const absenceByTeacher = buildAbsenceMap(input);
  const trace: Array<Record<string, unknown>> = [];
  const ruleCounts: Record<string, number> = {};

  const env: RuleEnv = {
    input,
    rng,
    now: () => new Date(0).toISOString(),
    freeTeachersAt: (period: number) => freeTeachersAt(input, period, absenceByTeacher, assignedPerPeriod),
    assignedPerPeriod,
    weekly,
    addTrace: (entry) => trace.push(entry),
  };

  // Sort deterministically so ordering never depends on input order.
  const targets = input.daySlots
    .filter((s) => {
      const abs = absenceByTeacher.get(s.teacherId);
      return abs && abs.has(s.period);
    })
    .filter((s) => !input.options.suspendedClasses.includes(normaliseClass(s.rawClass)))
    .sort((a, b) =>
      a.period - b.period ||
      a.rawClass.localeCompare(b.rawClass) ||
      a.teacherId.localeCompare(b.teacherId)
    );

  const cells: AssignedCell[] = [];
  const assignmentsByTeacher: Record<string, number> = {};
  let vacantCount = 0;
  let overCapCount = 0;
  const warnings: string[] = [];

  for (const slot of targets) {
    const ruleTrace: string[] = [];
    let free = env.freeTeachersAt(slot.period);

    // Run rule chain: each rule narrows/filters the candidate set.
    for (const rule of rules) {
      const before = free.size;
      const outcome = rule.apply({
        env,
        slot,
        absentTeacherId: slot.teacherId,
        candidates: free,
      });
      free = outcome.candidates;
      if (outcome.trace) ruleTrace.push(outcome.trace);
      if (before !== free.size) {
        ruleCounts[rule.key] = (ruleCounts[rule.key] ?? 0) + 1;
      }
    }

    const scored: Candidate[] = [];
    for (const teacherId of free) {
      const teacher = input.teachers.find((t) => t.id === teacherId);
      if (!teacher) continue;
      scored.push(scoreCandidate(env, teacher, slot.period, slot.rawClass));
    }
    scored.sort((a, b) => a.score - b.score || a.teacherId.localeCompare(b.teacherId));

    const pick = scored[0] ?? null;
    let fallback: AssignedCell["fallback"] = null;
    let overCap = false;

    if (!pick) {
      fallback = "VACANT";
      vacantCount++;
      warnings.push(`Vacant P${slot.period} ${slot.rawClass}`);
    } else {
      const w = weekly.get(pick.teacherId) ?? 0;
      if (w >= input.options.weeklyCap) {
        if (input.options.overCapOverride) {
          overCap = true;
          overCapCount++;
        } else {
          // Cap exceeded and no override — treat as vacant.
          fallback = "VACANT";
          vacantCount++;
          warnings.push(`Cap reached: ${pick.teacherId} P${slot.period}`);
        }
      }
    }

    const cell: AssignedCell = {
      period: slot.period,
      rawClass: slot.rawClass,
      absentTeacherId: slot.teacherId,
      substituteTeacherId: fallback === "VACANT" ? null : pick?.teacherId ?? null,
      fallback,
      overCap,
      ruleTrace,
    };
    cells.push(cell);

    if (cell.substituteTeacherId) {
      assignedPerPeriod.get(slot.period)!.add(cell.substituteTeacherId);
      weekly.set(cell.substituteTeacherId, (weekly.get(cell.substituteTeacherId) ?? 0) + 1);
      assignmentsByTeacher[cell.substituteTeacherId] =
        (assignmentsByTeacher[cell.substituteTeacherId] ?? 0) + 1;
      env.addTrace({
        period: slot.period,
        rawClass: slot.rawClass,
        absent: slot.teacherId,
        substitute: cell.substituteTeacherId,
        reasons: pick!.reasons,
        rules: ruleTrace,
      });
    } else {
      env.addTrace({
        period: slot.period,
        rawClass: slot.rawClass,
        absent: slot.teacherId,
        fallback,
        rules: ruleTrace,
      });
    }
  }

  return {
    cells,
    assignmentsByTeacher,
    diagnostics: { vacantCount, overCapCount, ruleCounts, warnings },
    trace,
  };
}

function buildAbsenceMap(input: EngineInput): Map<string, Set<number>> {
  const all = Array.from({ length: input.periodCount }, (_, i) => i + 1);
  const map = new Map<string, Set<number>>();
  for (const a of input.absentees) {
    let periods: number[] = [];
    switch (a.kind) {
      case "FULL":         periods = all; break;
      case "FIRST_HALF":   periods = all.filter((p) => p <= Math.floor(input.periodCount / 2)); break;
      case "SECOND_HALF":  periods = all.filter((p) => p >  Math.floor(input.periodCount / 2)); break;
      case "CUSTOM":       periods = (a.customPeriods ?? []).filter((p) => p >= 1 && p <= input.periodCount); break;
    }
    map.set(a.teacherId, new Set(periods));
  }
  return map;
}

function freeTeachersAt(
  input: EngineInput,
  period: number,
  absenceByTeacher: Map<string, Set<number>>,
  assignedPerPeriod: Map<number, Set<string>>,
): Set<string> {
  const out = new Set<string>();
  const already = assignedPerPeriod.get(period) ?? new Set();
  for (const t of input.teachers) {
    if (absenceByTeacher.get(t.id)?.has(period)) continue;
    if (already.has(t.id)) continue;
    const cell = (t.daySchedule[period] ?? "").trim();
    if (cell === "" || /^(FREE|OFF)$/i.test(cell)) out.add(t.id);
  }
  return out;
}

function normaliseClass(s: string): string {
  return s.replace(/\s+/g, " ").trim().toUpperCase();
}
