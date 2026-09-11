import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Shared Vite config for desktop (Tauri) and mobile (Capacitor). Both load the
// same built SPA from dist/. Tauri expects a fixed port + relative base.
// landing.html is a second static entry — the codescry.app marketing page —
// built alongside the app but never loaded by the desktop shell.
export default defineConfig({
  plugins: [react()],
  // Relative base so the bundle works from file:// (Tauri) and capacitor://.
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
