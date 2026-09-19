import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { releaseNotes } from "./changelog.build";

// Vite config for the app bundle, loaded by the Tauri desktop shell. It loads the
// same built SPA from dist/. Tauri expects a fixed port + relative base.
// landing.html + status.html are static entries — the codescry.app marketing
// page and its status page — built alongside the app but never loaded by the
// desktop shell.
const pkgVersion: string = JSON.parse(
  readFileSync(resolve(__dirname, "package.json"), "utf-8"),
).version;

export default defineConfig({
  plugins: [react()],
  // Build-time fallback for the About panel when the Tauri shell isn't there
  // (web preview / e2e); inside the shell the real version comes from app::getVersion.
  // __RELEASE_NOTES__ feeds the "What's new" modal shown after a version change.
  define: {
    __APP_VERSION__: JSON.stringify(pkgVersion),
    __RELEASE_NOTES__: JSON.stringify(releaseNotes()),
  },
  // Relative base so the bundle works when loaded from file:// by the Tauri shell.
  base: "./",
  build: {
    outDir: "dist",
    target: "es2020",
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        landing: resolve(__dirname, "landing.html"),
        status: resolve(__dirname, "status.html"),
        privacy: resolve(__dirname, "privacy.html"),
        terms: resolve(__dirname, "terms.html"),
        contact: resolve(__dirname, "contact.html"),
      },
    },
  },
  server: { port: 5173, strictPort: true },
});
