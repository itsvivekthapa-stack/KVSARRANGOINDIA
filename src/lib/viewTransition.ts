// Thin wrapper around the View Transitions API. Falls back to a plain call
// on browsers without support (Firefox today). Respects prefers-reduced-motion.

type StartVT = (cb: () => void) => { finished: Promise<void> };

export function startViewTransition(update: () => void): void {
  if (typeof document === "undefined") { update(); return; }
  const reduce = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const start = (document as unknown as { startViewTransition?: StartVT }).startViewTransition;
  if (reduce || typeof start !== "function") { update(); return; }
  try { start.call(document, update); } catch { update(); }
}
