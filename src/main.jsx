// Home Hub — src/main.jsx
// Entry point: mounts the app into index.html.
import { createRoot } from "react-dom/client";
import { HomeHubApp } from "./App.jsx";

createRoot(document.getElementById("root")).render(<HomeHubApp />);

// Online copies (not the folder copy): keep a copy of the app so it opens with no internet (1.31.0).
if (typeof navigator !== "undefined" && "serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => {}); });
}
