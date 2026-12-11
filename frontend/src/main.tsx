import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Fonts are bundled locally — the app never loads remote assets (local-first).
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import App from "./App";
import { installGlobalErrorLogging } from "./components/ErrorBoundary";
import "./index.css";

// Errors thrown outside React's render path never reach the boundary; log
// them to the same local file so it is a complete record.
installGlobalErrorLogging();

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found"); // i18n-ignore

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
