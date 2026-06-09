import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Deter right-click / drag / long-press save on images app-wide.
// (Note: cannot fully prevent saving — DevTools/screenshots still work.)
if (typeof window !== "undefined") {
  const isImg = (t: EventTarget | null) => t instanceof HTMLElement && t.tagName === "IMG";
  window.addEventListener("contextmenu", (e) => { if (isImg(e.target)) e.preventDefault(); });
  window.addEventListener("dragstart", (e) => { if (isImg(e.target)) e.preventDefault(); });
}

createRoot(document.getElementById("root")!).render(<App />);
