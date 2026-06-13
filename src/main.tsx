import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initAppVersionWatcher } from "./lib/appVersion";

// Deter right-click / drag / long-press save on images app-wide.
// (Note: cannot fully prevent saving — DevTools/screenshots still work.)
if (typeof window !== "undefined") {
  const isImg = (t: EventTarget | null) => t instanceof HTMLElement && t.tagName === "IMG";
  window.addEventListener("contextmenu", (e) => { if (isImg(e.target)) e.preventDefault(); });
  window.addEventListener("dragstart", (e) => { if (isImg(e.target)) e.preventDefault(); });
}

// Auto-detect new deploys and reload once so users never see a stale version.
initAppVersionWatcher();

createRoot(document.getElementById("root")!).render(<App />);
