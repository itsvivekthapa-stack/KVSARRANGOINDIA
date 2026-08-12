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

      // Phase 1: Activate exit wipes
      exitWipes.forEach(wipe => wipe.classList.add("active"));

      // Phase 2: Fade out content with Netflix-style cinematic zoom
      const content = splash.querySelector(".m3-app-content-wrapper") as HTMLElement;
      if (content) {
        content.style.transition = "opacity 0.8s cubic-bezier(0.8, 0, 0.1, 1), transform 1s cubic-bezier(0.8, 0, 0.1, 1), filter 0.8s ease";
        content.style.opacity = "0";
        content.style.transform = "scale(1.25) translateZ(0)"; // Hardware accelerated zoom
        content.style.filter = "blur(12px)";
      }

      // Phase 3: Total cleanup once the last wipe has passed (matching 1.2s animation + 0.2s delay)
      setTimeout(() => {
        if (splash && splash.parentNode) {
          splash.parentNode.removeChild(splash);
        }
      }, 1600); 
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
