// Build-time slice of docs/RELEASE_NOTES.md (the hand-written user release notes),
// injected into the bundle as __RELEASE_NOTES__ (see vite.config.ts /
// vitest.config.ts). Parsing happens here so the app ships only the last few
// releases instead of the whole file. Never the root CHANGELOG.md: that is the
// semantic-release log for developers, with links into the private repo.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseChangelog } from "./src/lib/changelog";

const here = dirname(fileURLToPath(import.meta.url));

/** Newest releases, ready for `define`. Missing/unreadable notes → empty list. */
export function releaseNotes(limit = 10) {
  try {
    const raw = readFileSync(resolve(here, "../docs/RELEASE_NOTES.md"), "utf-8");
    return parseChangelog(raw).slice(0, limit);
  } catch {
    return [];
  }
}
