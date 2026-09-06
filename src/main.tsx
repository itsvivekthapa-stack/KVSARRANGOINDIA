import { createRoot } from "react-dom/client";
import ShutdownPage from "./pages/ShutdownPage";
import "./index.css";

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(<ShutdownPage />);
}
