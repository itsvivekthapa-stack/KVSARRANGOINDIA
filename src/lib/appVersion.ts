// Auto-refresh the app when a new version is deployed.
// On Firebase Hosting, returning visitors can land on a cached index.html
// pointing to an older bundle. We poll /app-version.json (served no-cache)
// and silently reload once when it changes.

export const APP_VERSION = "1.0.3";

const VERSION_URL = "/app-version.json";
const STORAGE_KEY = "kvs-arrango:last-seen-version";

async function fetchDeployedVersion(): Promise<string | null> {
  try {
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, {
      cache: "no-store",
      credentials: "omit",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: string };
    return typeof data.version === "string" ? data.version : null;
  } catch {
    return null;
  }
}

function shouldSkip(): boolean {
  if (typeof window === "undefined") return true;
  const host = window.location.hostname;
  // Skip in Lovable preview / dev hosts
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.startsWith("id-preview--") ||
    host.startsWith("preview--") ||
    host.endsWith(".lovableproject.com") ||
    host.endsWith(".lovableproject-dev.com") ||
    host.endsWith(".lovable.app") === false && host.endsWith(".lovable.dev")
  ) {
    // Only allow real production hosts
    return !(host.endsWith(".web.app") || host.endsWith(".firebaseapp.com") || host.endsWith(".lovable.app") || host === "kvsarrango.web.app");
  }
  return false;
}

async function checkAndReload(): Promise<void> {
  const deployed = await fetchDeployedVersion();
  if (!deployed) return;

  if (deployed !== APP_VERSION) {
    const lastSeen = sessionStorage.getItem(STORAGE_KEY);
    // Avoid reload loops: only reload once per session for a given mismatch
    if (lastSeen === deployed) return;
    sessionStorage.setItem(STORAGE_KEY, deployed);
    // Hard reload to bypass any in-memory state
    window.location.reload();
  }
}

export function initAppVersionWatcher(): void {
  if (shouldSkip()) return;

  // Initial check shortly after load (don't block first paint)
  setTimeout(() => void checkAndReload(), 1500);

  // Re-check whenever the tab becomes visible again (user reopens PWA/tab)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void checkAndReload();
    }
  });

  // Re-check on focus as a safety net
  window.addEventListener("focus", () => void checkAndReload());
}
