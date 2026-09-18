import { useEffect, useState } from "react";
import { WifiOff, Wifi } from "lucide-react";

/**
 * Slim, non-blocking strip that appears when the browser reports offline
 * and briefly confirms when the connection returns. Follows the Slack /
 * Notion pattern — never covers the primary UI, never modal.
 */
export function OfflineBanner() {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    const goOffline = () => setOnline(false);
    const goOnline = () => {
      setOnline(true);
      setJustReconnected(true);
      window.setTimeout(() => setJustReconnected(false), 2500);
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (online && !justReconnected) return null;

  const offline = !online;
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        "fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-medium shadow-sm transition-colors " +
        (offline
          ? "bg-destructive text-destructive-foreground"
          : "bg-success text-success-foreground")
      }
    >
      {offline ? (
        <>
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>You're offline. Changes will sync when the connection returns.</span>
        </>
      ) : (
        <>
          <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back online</span>
        </>
      )}
    </div>
  );
}
