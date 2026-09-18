// Saturday CCA pool: on Saturdays, non-CCA teachers should not be pulled into
// CCA-tagged slots when CCA-pool teachers are available. Pure rule.

import type { EngineRule } from "./index.ts";

export const satCcaPool: EngineRule = {
  key: "sat-cca-pool",
  apply({ env, slot, candidates }) {
    if (env.input.dayLabel.toUpperCase() !== "SAT") return { candidates };
    const cls = slot.rawClass.toUpperCase();
    if (!cls.includes("CCA")) return { candidates };
    const pool = new Set<string>();
    for (const id of candidates) {
      const t = env.input.teachers.find((x) => x.id === id);
      if (t && (t.subject ?? "").toUpperCase() === "CCA") pool.add(id);
    }
    if (pool.size === 0) return { candidates, trace: "sat-cca-pool:empty-fallback" };
    return { candidates: pool, trace: "sat-cca-pool:applied" };
  },
};
