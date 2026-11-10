#!/usr/bin/env node
// Prints the user release notes for one version, cut from docs/RELEASE_NOTES.md (the
// hand-written notes the app shows in "What's new").
//
// dl-publish.yml uses it for the public download release, so the private release body
// (semantic-release's developer text, with links into this private repository) never
// reaches the public downloads page. A version without an entry gets a generic line and a
// workflow warning instead of failing the publish.
//
// Usage: node scripts/release-notes.mjs <tag> [notes-file]   e.g. v1.5.2

import { readFileSync } from "node:fs";

const FALLBACK = "Bug fixes and improvements.";
const TOP_HEADING = /^#{1,2}\s/;
const VERSION_HEADING = /^#{1,2}\s+v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\b/;

/** The body under "## <version> (...)" up to the next h1/h2, trimmed; "" if there is none. */
function notesFor(markdown, version) {
  const out = [];
  let inside = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (TOP_HEADING.test(line)) {
      if (inside) break;
      inside = VERSION_HEADING.exec(line)?.[1] === version;
      continue;
    }
    if (inside) out.push(line);
  }
  return out.join("\n").trim();
}

const [tag, file = "docs/RELEASE_NOTES.md"] = process.argv.slice(2);
if (!tag) {
  console.error("usage: node scripts/release-notes.mjs <tag> [notes-file]");
  process.exit(2);
}
const version = tag.replace(/^v/, "");
const notes = notesFor(readFileSync(file, "utf-8"), version);
if (!notes) {
  console.error(`::warning::${file} has no entry for ${version}; the release says "${FALLBACK}"`);
}
process.stdout.write(`${notes || FALLBACK}\n`);
