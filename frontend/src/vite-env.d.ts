/// <reference types="vite/client" />

// Font packages imported only for their CSS side effect ship no types; TypeScript 6
// checks side-effect imports, so declare them.
declare module "@fontsource-variable/*";

// Injected by vite.config.ts from package.json — About panel fallback version.
declare const __APP_VERSION__: string;

// Injected by vite.config.ts / vitest.config.ts from docs/RELEASE_NOTES.md —
// source for the "What's new" modal (newest releases first).
declare const __RELEASE_NOTES__: import("./lib/changelog").ReleaseEntry[];
