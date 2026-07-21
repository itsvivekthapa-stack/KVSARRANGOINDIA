// Route prefetch registry. Each key matches a route path prefix; the loader
// mirrors the dynamic import in App.tsx so prefetching warms the same chunk
// React.lazy will later request.

type Loader = () => Promise<unknown>;

const loaders: Record<string, Loader> = {
  "/student": () => import("@/pages/Student"),
  "/auth": () => import("@/pages/Auth"),
  "/forgot-password": () => import("@/pages/ForgotPassword"),
  "/reset-password": () => import("@/pages/ResetPassword"),
  "/pending-approval": () => import("@/pages/PendingApproval"),
  "/admin/upload": () => import("@/pages/admin/Upload"),
  "/admin/arrangements": () => import("@/pages/admin/Arrangements"),
  "/admin/admins": () => import("@/pages/admin/Admins"),
  "/admin/profile": () => import("@/pages/admin/Profile"),
  "/admin/arrango-gen": () => import("@/pages/admin/ArrangoGen"),
  "/admin/timetable": () => import("@/pages/admin/Timetable"),
  "/admin/teachers": () => import("@/pages/admin/Teachers"),
  "/admin/tutorial": () => import("@/pages/admin/Tutorial"),
  "/admin": () => import("@/pages/admin/Dashboard"),
};

const primed = new Set<string>();

export function prefetchRoute(to: string): void {
  if (typeof window === "undefined") return;
  // On slow / metered networks, do nothing — save the teacher's data.
  const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData) return;
  if (conn?.effectiveType && /(^|-)2g$/.test(conn.effectiveType)) return;

  // Match longest prefix
  const key = Object.keys(loaders)
    .filter((k) => to === k || to.startsWith(k + "/"))
    .sort((a, b) => b.length - a.length)[0];
  if (!key || primed.has(key)) return;
  primed.add(key);
  const run = () => {
    try { void loaders[key](); } catch { /* ignore */ }
  };
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(run, { timeout: 1500 });
  else setTimeout(run, 150);
}
