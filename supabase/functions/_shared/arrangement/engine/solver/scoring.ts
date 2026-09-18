// Deterministic candidate scoring. Pure.

import type { Candidate, RuleEnv, TeacherView } from "../types.ts";

export function scoreCandidate(
  env: RuleEnv,
  teacher: TeacherView,
  period: number,
  rawClass: string,
): Candidate {
  const reasons: string[] = [];
  const weekly = env.weekly.get(teacher.id) ?? 0;
  const cap = env.input.options.weeklyCap;

  // Prefer teachers with lower weekly load (load-balance).
  let score = weekly;

  // Subject match preferred.
  const cellSubject = detectSubject(rawClass);
  if (teacher.subject && cellSubject && teacher.subject === cellSubject) {
    score -= 5;
    reasons.push("subject-match");
  }

  // Penalise near-cap teachers.
  if (weekly >= cap - 3) {
    score += 3;
    reasons.push("near-cap");
  }

  // Tiny deterministic jitter from seeded RNG to break ties reproducibly.
  score += env.rng() * 0.01;

  return { teacherId: teacher.id, score, reasons };
}

function detectSubject(rawClass: string): string | null {
  const m = rawClass.toUpperCase().match(/\((PR|TH|LAB|FULL|CCA|LIB|SPORTS)\)/);
  return m ? m[1] : null;
}
