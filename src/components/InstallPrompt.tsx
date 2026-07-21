import { useEffect, useState } from "react";
import { Download, X, Share } from "lucide-react";
import { Button } from "@/components/ui/button";

// A cross-platform "install this app" prompt.
// - Chromium (Android/desktop): captures beforeinstallprompt and calls prompt() on tap.
// - iOS Safari: shows a short instruction card (Share → Add to Home Screen).
// - Already installed / standalone: renders nothing.

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISSED_KEY = "arrango:install-dismissed-at";
const DISMISS_DAYS = 7;

function recentlyDismissed(): boolean {
  const raw = localStorage.getItem(DISMISSED_KEY);
  if (!raw) return false;
  const ts = Number(raw);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts < DISMISS_DAYS * 24 * 60 * 60 * 1000;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mm = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone = (navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(mm || iosStandalone);
}

function isIos(): boolean {
  const ua = navigator.userAgent || "";
  return /iPad|iPhone|iPod/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIos, setShowIos] = useState(false);

  useEffect(() => {
    if (isStandalone() || recentlyDismissed()) return;

    const onBIP = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBIP);

    // iOS never fires beforeinstallprompt — show a hint after a delay so the
    // homepage paints first and we don't nag first-time visitors instantly.
    let iosTimer: number | undefined;
    if (isIos()) {
      iosTimer = window.setTimeout(() => setShowIos(true), 4000);
    }

    const onInstalled = () => {
      setDeferred(null);
      setShowIos(false);
    };
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBIP);
      window.removeEventListener("appinstalled", onInstalled);
      if (iosTimer) window.clearTimeout(iosTimer);
    };
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    setDeferred(null);
    setShowIos(false);
  };

  const install = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      /* ignore */
    } finally {
      setDeferred(null);
    }
  };

  if (!deferred && !showIos) return null;

  return (
    <div
      role="dialog"
      aria-label="Install KVS Arrango"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md rounded-2xl border border-border bg-card p-4 shadow-2xl md:left-auto md:right-6"
    >
      <button
        onClick={dismiss}
        aria-label="Dismiss install prompt"
        className="absolute right-2 top-2 rounded-full p-1 text-muted-foreground hover:bg-muted"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-start gap-3 pr-6">
        <img
          src="/arrango-icon-192.png?v=9"
          alt=""
          className="h-11 w-11 rounded-xl"
          width={44}
          height={44}
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">Install KVS Arrango</p>
          {deferred ? (
            <>
              <p className="mt-0.5 text-xs text-muted-foreground">
                One tap to add to your home screen. Opens instantly, works on weak Wi-Fi.
              </p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" onClick={install} className="gap-1.5">
                  <Download className="h-3.5 w-3.5" /> Install
                </Button>
                <Button size="sm" variant="ghost" onClick={dismiss}>
                  Not now
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              Tap <Share className="inline h-3.5 w-3.5 align-[-2px]" /> Share in Safari, then{" "}
              <span className="font-medium text-foreground">Add to Home Screen</span>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
