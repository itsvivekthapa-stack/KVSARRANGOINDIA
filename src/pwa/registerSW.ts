// Guarded PWA service worker registration.
// Follows the Lovable PWA skill: never registers in dev, iframe, or Lovable
// preview/editor hosts. Supports a ?sw=off kill switch to unregister the
// installed app SW during incident response.

import { registerSW } from "virtual:pwa-register";
import { toast } from "sonner";

const APP_SW_URL = "/sw.js";

function isRefusedContext(): boolean {
  if (typeof window === "undefined") return true;
  if (!import.meta.env.PROD) return true;
  try {
    if (window.top !== window.self) return true;
  } catch {
    return true; // cross-origin frame access denied → we're framed
  }
  const url = new URL(window.location.href);
  if (url.searchParams.get("sw") === "off") return true;
  const host = window.location.hostname;
  if (host.startsWith("id-preview--") || host.startsWith("preview--")) return true;
  if (host === "lovableproject.com" || host.endsWith(".lovableproject.com")) return true;
  if (host === "lovableproject-dev.com" || host.endsWith(".lovableproject-dev.com")) return true;
  if (host === "beta.lovable.dev" || host.endsWith(".beta.lovable.dev")) return true;
  return false;
}

async function unregisterAppSW() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.allSettled(
      regs
        .filter((r) => {
          const script = r.active?.scriptURL || r.waiting?.scriptURL || r.installing?.scriptURL || "";
          return script.endsWith(APP_SW_URL);
        })
        .map((r) => r.unregister()),
    );
  } catch {
    /* ignore */
  }
}

export function initPWA() {
  if (isRefusedContext()) {
    void unregisterAppSW();
    return;
  }

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      toast("A new version is available", {
        description: "Tap update to get the latest KVS Arrango.",
        duration: 10000,
        action: {
          label: "Update",
          onClick: () => {
            void updateSW(true);
          },
        },
      });
    },
    onOfflineReady() {
      toast.success("Ready for slow networks", {
        description: "KVS Arrango will now open instantly, even on weak Wi-Fi.",
        duration: 4000,
      });
    },
    onRegisterError(err) {
      // Never surface to users; keep console signal for debugging.
      console.warn("[pwa] registration failed:", err);
    },
  });
}
