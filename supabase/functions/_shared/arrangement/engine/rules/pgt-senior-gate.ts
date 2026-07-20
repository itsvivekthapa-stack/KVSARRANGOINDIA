// Only PGTs may cover senior classes (XI, XII). Pure rule.

import type { EngineRule } from "./index.ts";

const SENIOR_RE = /^(XI|XII)\b/;

export const pgtSeniorGate: EngineRule = {
  key: "pgt-senior-gate",
  apply({ env, slot, candidates }) {
    if (!SENIOR_RE.test(slot.rawClass.trim().toUpperCase())) {
      return { candidates };
    }
    const filtered = new Set<string>();
    for (const id of candidates) {
      const t = env.input.teachers.find((x) => x.id === id);
      if (t && (t.category ?? "").toUpperCase() === "PGT") filtered.add(id);
    }
    return { candidates: filtered, trace: "pgt-senior-gate:applied" };
  },
};
