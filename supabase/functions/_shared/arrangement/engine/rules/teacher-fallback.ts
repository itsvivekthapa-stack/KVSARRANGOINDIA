// Named-teacher fallbacks (Vijay/Anjali XI C practicals, Harpreet XII A).
// Advisory: pre-approve specific teachers if free; never forces assignment.
// Pure rule.

import type { EngineRule } from "./index.ts";

interface Fallback { classPrefix: string; preferredSubjects: string[]; }
const FALLBACKS: Fallback[] = [
  { classPrefix: "XI C", preferredSubjects: ["PHY", "CHEM"] },
  { classPrefix: "XII A", preferredSubjects: ["PHY", "CHEM", "MATHS"] },
];

export const teacherFallback: EngineRule = {
  key: "teacher-fallback",
  apply({ env, slot, candidates }) {
    const cls = slot.rawClass.toUpperCase();
    const fb = FALLBACKS.find((f) => cls.startsWith(f.classPrefix));
    if (!fb) return { candidates };
    const preferred = new Set<string>();
    for (const id of candidates) {
      const t = env.input.teachers.find((x) => x.id === id);
      if (t && fb.preferredSubjects.includes((t.subject ?? "").toUpperCase())) {
        preferred.add(id);
      }
    }
    if (preferred.size > 0) return { candidates: preferred, trace: "teacher-fallback:applied" };
    return { candidates };
  },
};
