import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@excalidraw/excalidraw/index.css";
import "./index.css";
import App from "./App";

// Na dotykovém zařízení (iPad) požádat, aby Safari data v IndexedDB samo nemazalo.
if (window.matchMedia("(pointer: coarse)").matches) void navigator.storage?.persist?.();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
