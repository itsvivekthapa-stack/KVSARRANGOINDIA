// Bare CLA handling: raw class labelled just "CLA" without a section is a
// non-teaching duty and should not consume a substitute unless explicit.
// Pure rule.

import type { EngineRule } from "./index.ts";

export const bareCla: EngineRule = {
  key: "bare-cla",
  apply({ slot, candidates }) {
    const cls = slot.rawClass.trim().toUpperCase();
    if (cls === "CLA") {
      // Yield empty set → assignment loop records fallback = SELF_STUDY/VACANT.
      return { candidates: new Set(), trace: "bare-cla:no-sub-required" };
    }
    return { candidates };
  },
};
