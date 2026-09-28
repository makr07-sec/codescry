import { readFileSync } from "node:fs";
import { defineConfig, configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import { releaseNotes } from "./changelog.build";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8"));

export default defineConfig({
  plugins: [react()],
  // Mirrors vite.config.ts so components reading these compile-time constants
  // behave the same under vitest.
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __RELEASE_NOTES__: JSON.stringify(releaseNotes()),
  },
  test: {
    environment: "jsdom",
    globals: true,
    // jsdom gaps (matchMedia, scrollIntoView) + the jest-axe matcher.
    setupFiles: ["./src/test/setup.ts"],
    // setup.ts lets a single wait run 5 s, so a test needs room for more
    // than one; 15 s as in the fleet templates.
    testTimeout: 15_000,
    css: false,
    // Playwright specs live in e2e/ and import @playwright/test — keep vitest out.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
