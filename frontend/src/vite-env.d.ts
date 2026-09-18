/// <reference types="vite/client" />

// Injected by vite.config.ts from package.json — About panel fallback version.
declare const __APP_VERSION__: string;

// Injected by vite.config.ts / vitest.config.ts from the repo CHANGELOG.md —
// source for the "What's new" modal (newest releases first).
declare const __RELEASE_NOTES__: import("./lib/changelog").ReleaseEntry[];
