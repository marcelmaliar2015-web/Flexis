// Entry of the notification popup window (popup.html).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import { initBridge, isTauri } from "../lib/bridge";
import { PopupApp } from "./PopupApp";

document.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("keydown", (e) => {
  if (e.key === "F5" || ((e.ctrlKey || e.metaKey) && (e.key === "r" || e.key === "R"))) e.preventDefault();
});
// In the browser mock, show the popup over a desktop-like backdrop for review.
if (!isTauri) document.documentElement.dataset.mockDesktop = "1";

initBridge().then(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <PopupApp />
    </StrictMode>,
  );
});
