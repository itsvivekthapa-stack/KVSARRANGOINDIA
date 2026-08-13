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
  const startTime = performance.now();
  let frameCount = 0;
  let lastFrameTime = performance.now();
  let droppedFrames = 0;

  // Real-time performance profiling
  const perfData = {
    loadTime: 0,
    jsExecution: 0,
    droppedFrames: 0,
    fps: 0,
    watchdogTriggered: false
  };

  const updatePerfOverlay = () => {
    const overlay = document.getElementById("boot-perf-overlay");
    if (!overlay) return;
    
    const isDev = window.location.hostname === 'localhost' || window.location.search.includes('debug=true');
    if (!isDev) return;

    overlay.style.display = 'block';
    overlay.innerHTML = `
      ARRANGO PERF PROFILER<br/>
      Load Time: ${perfData.loadTime.toFixed(0)}ms<br/>
      JS Boot: ${perfData.jsExecution.toFixed(0)}ms<br/>
      Dropped Frames: ${perfData.droppedFrames}<br/>
      Status: ${splashCleaned ? 'CLEANED' : 'ACTIVE'}<br/>
      Watchdog: ${perfData.watchdogTriggered ? 'TRIGGERED' : 'SAFE'}
    `;
  };

  const trackFrames = () => {
    if (splashCleaned) return;
    const now = performance.now();
    const delta = now - lastFrameTime;
    if (delta > 32) { // Dropped frame (assumes 60Hz)
      droppedFrames++;
      perfData.droppedFrames = droppedFrames;
    }
    lastFrameTime = now;
    frameCount++;
    updatePerfOverlay();
    requestAnimationFrame(trackFrames);
  };
  requestAnimationFrame(trackFrames);

  const cleanupSplash = (reason = 'normal') => {
    if (splashCleaned) return;
    const splash = document.getElementById("kvs-boot");
    if (splash) {
      splashCleaned = true;
      if (reason === 'watchdog') perfData.watchdogTriggered = true;
      
      const exitWipes = splash.querySelectorAll(".m3-exit-wipe");
      const content = splash.querySelector(".m3-app-content-wrapper") as HTMLElement;
      
      void splash.offsetHeight;

      // STUCK PREVENTION: Hardware accelerated transparency
      splash.classList.add("exiting");
      splash.style.backgroundColor = "transparent";
      splash.style.transition = "background-color 0.8s cubic-bezier(0.8, 0, 0.2, 1)";

      // PHASE 1: Netflix Cinematic Wipe-Out
      // Netflix uses a sharp scale-up + focus shift during the reveal
      if (content) {
        content.style.transition = "opacity 0.7s cubic-bezier(0.8, 0, 0.2, 1), transform 1.6s cubic-bezier(0.8, 0, 0.2, 1), filter 0.8s ease";
        content.style.transform = "scale(4.5) translate3d(0, 0, 0)"; // Deep zoom
        content.style.opacity = "0";
        content.style.filter = "blur(80px) brightness(1.5)";
      }

      // PHASE 2: Trigger exit wipes (Netflix-style travel)
      exitWipes.forEach((wipe, i) => {
        (wipe as HTMLElement).style.zIndex = (99999 + i).toString();
        wipe.classList.add("active");
      });


      const finalWipe = exitWipes.item(exitWipes.length - 1);
      
      const removeSplash = () => {
        if (splash && splash.parentNode) {
          splash.style.display = 'none';
          splash.parentNode.removeChild(splash);
          document.body.style.overflow = "";
          
          const overlay = document.getElementById("boot-perf-overlay");
          if (overlay) setTimeout(() => overlay.style.opacity = '0.5', 2000);
        }
      };

      if (finalWipe) {
        finalWipe.addEventListener("animationend", removeSplash, { once: true });
      }
      setTimeout(removeSplash, 3000); 
    }
  };

  const jsStart = performance.now();
  perfData.jsExecution = jsStart - startTime;

  // WATCHDOG: Global recovery
  const splashWatchdog = setTimeout(() => cleanupSplash('watchdog'), 15000); 

  window.addEventListener('load', () => {
    perfData.loadTime = performance.now() - startTime;
    updatePerfOverlay();
    
    const elapsed = performance.now() - startTime;
    const remaining = Math.max(0, MIN_SPLASH_TIME - elapsed);
    setTimeout(() => {
      clearTimeout(splashWatchdog);
      cleanupSplash();
    }, remaining);
  });
  
  // Backup timer
  setTimeout(() => {
    clearTimeout(splashWatchdog);
    cleanupSplash();
  }, MIN_SPLASH_TIME + 6000);
}

