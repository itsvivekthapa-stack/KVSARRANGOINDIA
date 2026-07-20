// Auto-merge cap: pass-through gate. Real merge suggestions are produced by
// a downstream planner in M7; here we only enforce the "no candidate can be
// asked to run more than two adjacent merged periods" invariant by filtering
// out teachers already assigned in both neighbouring periods. Pure rule.

import type { EngineRule } from "./index.ts";

export const mergeLimits: EngineRule = {
  key: "merge-limits",
  apply({ env, slot, candidates }) {
    if (!env.input.options.autoMerge) return { candidates };
    const p = slot.period;
    const prev = env.assignedPerPeriod.get(p - 1) ?? new Set();
    const next = env.assignedPerPeriod.get(p + 1) ?? new Set();
    const filtered = new Set<string>();
    for (const id of candidates) {
      if (prev.has(id) && next.has(id)) continue;
      filtered.add(id);
    }
    return { candidates: filtered };
  },
};
