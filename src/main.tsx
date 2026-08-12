import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initAppVersionWatcher } from "./lib/appVersion";
import { loadActiveTimetable } from "./lib/timetableStore";
import { initPWA } from "./pwa/registerSW";
import { initImageRecovery } from "./lib/imageRecovery";

// Deter right-click / drag / long-press save on images app-wide.
// (Note: cannot fully prevent saving — DevTools/screenshots still work.)
if (typeof window !== "undefined") {
  const isImg = (t: EventTarget | null) => t instanceof HTMLElement && t.tagName === "IMG";
  window.addEventListener("contextmenu", (e) => { if (isImg(e.target)) e.preventDefault(); });
  window.addEventListener("dragstart", (e) => { if (isImg(e.target)) e.preventDefault(); });
}

// Self-heal any image that fails to load (transient network, cold cache, proxies).
initImageRecovery();

// Auto-detect new deploys and reload once so users never see a stale version.
initAppVersionWatcher();

// Register the offline-capable service worker (guarded: skipped in dev/preview).
initPWA();

// Kick off active-timetable load so TEACHERS is populated before admin pages render.
void loadActiveTimetable();

// Quietly prefetch the most-visited route chunks after the homepage is idle,
// so the first click into /student or /auth feels instant on slow networks.
// Uses requestIdleCallback so it never competes with the initial paint.
if (typeof window !== "undefined") {
  const prefetch = () => {
    void import("./pages/Student");
    void import("./pages/Auth");
  };
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(prefetch, { timeout: 4000 });
  else setTimeout(prefetch, 2500);
}

// Controlled hydration for M3 boot screen.
// We hold the boot screen for a minimum duration to allow the animation
// to play smoothly, then fade out before revealing the React app.
const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  
  // Start mounting immediately, but keep the splash visible.
  root.render(<App />);

  // Minimum duration to show splash (4.5s)
  const MIN_SPLASH_TIME = 4500;

  const cleanupSplash = () => {
    // We check the splash element directly in the document, not just inside root
    const splash = document.getElementById("kvs-boot");
    if (splash) {
      // Trigger the end-of-app-boot color wipes
      const exitWipes = splash.querySelectorAll(".m3-exit-wipe");
      exitWipes.forEach(wipe => wipe.classList.add("active"));

      // Transition out the main splash content
      splash.style.transition = "opacity 0.8s cubic-bezier(0.77, 0, 0.175, 1), filter 0.8s ease";
      splash.style.opacity = "0";
      splash.style.filter = "blur(15px)";
      splash.style.pointerEvents = "none";
      
      // Remove from DOM after transition completes
      setTimeout(() => {
        if (splash.parentNode) {
          splash.parentNode.removeChild(splash);
        }
      }, 800);
    }
  };

  // Wait for the minimum duration before starting the exit sequence
  setTimeout(cleanupSplash, MIN_SPLASH_TIME);
}


