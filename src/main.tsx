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

  // Extended splash time for high-end PCs/Smartboards: 5.5s
  setTimeout(() => {
    const splash = document.getElementById("kvs-boot");
    if (splash) {
      // 1. Trigger the EXIT sequence wipes (Blue -> White -> Ivory sweep)
      // This is the motion designer "wipe" that plays AFTER the splash content.
      const exitWipes = splash.querySelectorAll(".m3-exit-wipe");
      exitWipes.forEach(wipe => {
        (wipe as HTMLElement).style.display = "block";
        wipe.classList.add("active");
      });

      // 2. Wait for the wipe sequence to cover the screen (approx 1.1s)
      // then remove the splash to reveal the React app beneath.
      setTimeout(() => {
        splash.style.transition = "opacity 0.5s ease-out";
        splash.style.opacity = "0";
        splash.style.pointerEvents = "none";
        
        setTimeout(() => splash.remove(), 500);
      }, 1100); 
    }
  }, 5500);
}


