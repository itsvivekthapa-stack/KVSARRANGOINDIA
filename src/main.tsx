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

  const MIN_SPLASH_TIME = 3500;
  let splashCleaned = false;

  const cleanupSplash = () => {
    if (splashCleaned) return;
    const splash = document.getElementById("kvs-boot");
    if (splash) {
      splashCleaned = true;
      const exitWipes = splash.querySelectorAll(".m3-exit-wipe");
      const content = splash.querySelector(".m3-app-content-wrapper") as HTMLElement;
      
      // Force hardware acceleration and clear layout
      void splash.offsetHeight;

      // STUCK PREVENTION: Make background transparent so app is visible underneath
      splash.classList.add("exiting");
      splash.style.backgroundColor = "transparent";

      // PHASE 1: Cinematic Exit Animation (Amazon Prime/Netflix forward-motion zoom)
      if (content) {
        content.style.transition = "opacity 0.8s cubic-bezier(0.4, 0, 1, 1), transform 1.2s cubic-bezier(0.2, 0, 0, 1), filter 0.8s ease";
        content.style.transform = "scale(6.5) translate3d(0, 0, 100px)";
        content.style.opacity = "0";
        content.style.filter = "blur(120px) brightness(2.5) contrast(1.5)";
      }

      // PHASE 2: Trigger exit wipes (hardware-accelerated)
      exitWipes.forEach(wipe => wipe.classList.add("active"));

      const finalWipe = exitWipes.item(exitWipes.length - 1);
      
      const removeSplash = () => {
        if (splash && splash.parentNode) {
          splash.style.display = 'none'; // Instant hide
          splash.parentNode.removeChild(splash);
          document.body.style.overflow = "";
        }
      };

      // Phase 3: Absolute removal on wipe completion or timeout
      if (finalWipe) {
        finalWipe.addEventListener("animationend", removeSplash, { once: true });
      }
      setTimeout(removeSplash, 1400); 
    }
  };

  // WATCHDOG: Global recovery if splash gets stuck or window load hangs
  const splashWatchdog = setTimeout(cleanupSplash, 12000); // Extended watchdog for smartboards/slower assets

  const startTime = Date.now();
  window.addEventListener('load', () => {
    const elapsed = Date.now() - startTime;
    const remaining = Math.max(0, MIN_SPLASH_TIME - elapsed);
    setTimeout(() => {
      clearTimeout(splashWatchdog);
      cleanupSplash();
    }, remaining);
  });
  
  setTimeout(() => {
    clearTimeout(splashWatchdog);
    cleanupSplash();
  }, MIN_SPLASH_TIME + 5000);
}
