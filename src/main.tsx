import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initAppVersionWatcher } from "./lib/appVersion";
import { loadActiveTimetable } from "./lib/timetableStore";
import { initPWA } from "./pwa/registerSW";
import { initImageRecovery } from "./lib/imageRecovery";

// Deter right-click / drag / long-press save on images app-wide.
if (typeof window !== "undefined") {
  const isImg = (t: EventTarget | null) => t instanceof HTMLElement && t.tagName === "IMG";
  window.addEventListener("contextmenu", (e) => { if (isImg(e.target)) e.preventDefault(); });
  window.addEventListener("dragstart", (e) => { if (isImg(e.target)) e.preventDefault(); });
}

initImageRecovery();
initAppVersionWatcher();
initPWA();
void loadActiveTimetable();

if (typeof window !== "undefined") {
  const prefetch = () => {
    void import("./pages/Student");
    void import("./pages/Auth");
  };
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(prefetch, { timeout: 4000 });
  else setTimeout(prefetch, 2500);
}

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(<App />);

  const MIN_SPLASH_TIME = 1800;
  let splashCleaned = false;

  const cleanupSplash = () => {
    if (splashCleaned) return;
    const splash = document.getElementById("kvs-boot");
    if (!splash) return;
    
    splashCleaned = true;
    const exitWipes = splash.querySelectorAll(".m3-exit-wipe");
    
    // 1. Trigger Prime Video / Netflix scale-out immediately
    splash.classList.add("exiting");
    
    // 2. Start exit wipes with a tiny staggered delay for visual momentum
    setTimeout(() => {
      exitWipes.forEach(wipe => wipe.classList.add("active"));
    }, 100);

    const removeSplash = () => {
      if (splash && splash.parentNode) {
        splash.style.display = 'none';
        splash.parentNode.removeChild(splash);
        document.body.style.overflow = "";
      }
    };

    // 3. Absolute cleanup after wipes finish (1s duration + 0.2s max delay)
    const finalWipe = exitWipes.item(exitWipes.length - 1);
    if (finalWipe) {
      finalWipe.addEventListener("animationend", removeSplash, { once: true });
    }
    
    // Safety fallback
    setTimeout(removeSplash, 1500);
  };

  const splashWatchdog = setTimeout(cleanupSplash, 10000);

  const startTime = Date.now();
  window.addEventListener('load', () => {
    const elapsed = Date.now() - startTime;
    const remaining = Math.max(0, MIN_SPLASH_TIME - elapsed);
    setTimeout(() => {
      clearTimeout(splashWatchdog);
      cleanupSplash();
    }, remaining);
  });
  
  // Hard limit for splash visibility
  setTimeout(() => {
    clearTimeout(splashWatchdog);
    cleanupSplash();
  }, MIN_SPLASH_TIME + 4000);
}
