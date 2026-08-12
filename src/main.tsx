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

  const cleanupSplash = () => {
    const splash = document.getElementById("kvs-boot");
    if (splash) {
      const exitWipes = splash.querySelectorAll(".m3-exit-wipe");
      exitWipes.forEach(wipe => wipe.classList.add("active"));

      splash.style.transition = "opacity 0.8s cubic-bezier(0.77, 0, 0.175, 1), filter 0.8s ease";
      splash.style.opacity = "0";
      splash.style.filter = "blur(15px)";
      splash.style.pointerEvents = "none";
      
      setTimeout(() => {
        if (splash && splash.parentNode) {
          splash.parentNode.removeChild(splash);
        }
      }, 1200);
    }
  };

  window.addEventListener('load', () => {
    setTimeout(cleanupSplash, MIN_SPLASH_TIME);
  });
  
  // Fallback for cases where load event already fired or takes too long
  setTimeout(cleanupSplash, MIN_SPLASH_TIME + 2000);
}
