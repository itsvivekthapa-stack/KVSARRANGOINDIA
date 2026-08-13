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

  const MIN_SPLASH_TIME = 4500;
  let splashCleaned = false;

  const cleanupSplash = () => {
    if (splashCleaned) return;
    const splash = document.getElementById("kvs-boot");
    if (splash) {
      splashCleaned = true;
      const exitWipes = splash.querySelectorAll(".m3-exit-wipe");
      
      // Force layout recalculation to ensure animations trigger reliably
      void splash.offsetHeight;

      // Release the background IMMEDIATELY so the wipes reveal the live app
      splash.classList.add("exiting");
      splash.style.backgroundColor = "transparent";

      const exitWipes = splash.querySelectorAll(".m3-exit-wipe");
      const content = splash.querySelector(".m3-app-content-wrapper") as HTMLElement;
      
      // Phase 1: Start the cinematic Netflix-style forward-zoom
      if (content) {
        content.style.transition = "opacity 0.9s cubic-bezier(0.4, 0, 1, 1), transform 1.8s cubic-bezier(0.22, 1, 0.36, 1), filter 0.8s ease";
        content.style.opacity = "0";
        content.style.transform = "scale(2.2) translate3d(0, 0, 0)";
        content.style.filter = "blur(30px)";
      }

      // Phase 2: Trigger hardware-accelerated wipes
      exitWipes.forEach(wipe => wipe.classList.add("active"));

      const finalWipe = exitWipes.item(exitWipes.length - 1);
      const removeSplash = () => {
        if (splash && splash.parentNode) {
          splash.parentNode.removeChild(splash);
          document.body.style.overflow = "";
        }
      };

      // Ensure removal happens precisely when the last wipe clears the screen
      finalWipe?.addEventListener("animationend", removeSplash, { once: true });
      setTimeout(removeSplash, 2200); // Bulletproof cleanup timeout
    }
  };

  const startTime = Date.now();
  window.addEventListener('load', () => {
    const elapsed = Date.now() - startTime;
    const remaining = Math.max(0, MIN_SPLASH_TIME - elapsed);
    setTimeout(cleanupSplash, remaining);
  });
  
  setTimeout(cleanupSplash, MIN_SPLASH_TIME + 5000);
}
