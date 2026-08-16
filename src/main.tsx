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
    void import("./pages/TempServiceUpdate");
  };
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(prefetch, { timeout: 4000 });
  else setTimeout(prefetch, 2500);
}

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(<App />);

  const MIN_SPLASH_TIME = 2800;
  let splashCleaned = false;

  const cleanupSplash = () => {
    if (splashCleaned) return;
    const splash = document.getElementById("kvs-boot");
    if (splash) {
      splashCleaned = true;
      const exitWipes = splash.querySelectorAll(".m3-exit-wipe");
      
      // Force layout recalculation to ensure animations trigger reliably
      void splash.offsetHeight;

      // Release the completed intro layers so the travelling exit wipe reveals
      // the already-rendered homepage rather than another static ivory frame.
      splash.classList.add("exiting");

      const finalWipe = exitWipes.item(exitWipes.length - 1);

      // The wipe travels completely across the viewport, revealing the ready app
      // behind it instead of stopping on a fully covered frame.
      exitWipes.forEach(wipe => wipe.classList.add("active"));

      // Phase 2: Fade out content with Netflix-style cinematic zoom
      const content = splash.querySelector(".m3-app-content-wrapper") as HTMLElement;
      if (content) {
        content.style.transition = "opacity 0.65s cubic-bezier(0.4, 0, 1, 1), transform 1.1s cubic-bezier(0.76, 0, 0.24, 1), filter 0.65s ease";
        content.style.opacity = "0";
        content.style.transform = "scale(1.16) translateZ(0)";
        content.style.filter = "blur(8px)";
      }

      const removeSplash = () => {
        if (splash && splash.parentNode) {
          splash.parentNode.removeChild(splash);
        }
      };

      // Remove on the real animation boundary; retain a safety timeout for
      // background tabs and browsers that suppress animation events.
      finalWipe?.addEventListener("animationend", removeSplash, { once: true });
      setTimeout(removeSplash, 1800);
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
