// docs/RELEASE_NOTES.md → structured release notes for the "What's new" modal.
// The parser runs at BUILD time (changelog.build.ts injects the sliced result as
// __RELEASE_NOTES__), so nothing here may import node APIs — it stays pure so the
// same module can be unit-tested and imported by the app bundle.

export interface ReleaseSection {
  title: string;
  items: string[];
}

export interface ReleaseEntry {
  version: string;
  date: string | null;
  sections: ReleaseSection[];
}

// docs/RELEASE_NOTES.md uses "## 1.5.2 (2026-11-08)" and "### Fixed" groups; the
// semantic-release form "# [1.1.0](compare-url) (2026-06-13)" parses the same way.
const VERSION_HEADING = /^#{1,2}\s+.*?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/;
const TOP_HEADING = /^#{1,2}\s+/;
const SECTION_HEADING = /^#{3,}\s+(.*\S)/;
const BULLET = /^\s*[*-]\s+(.*\S)/;
const DATE = /\((\d{4}-\d{2}-\d{2})\)\s*$/;

const UNGROUPED = "Changes";

/** Strips commit/issue link noise so a bullet reads as a sentence. */
function cleanItem(raw: string): string {
  return raw
    .replace(/\s*\(\[[^\]]*\]\([^)]*\)\)/g, "") // trailing ([abc1234](url)) / ([#19](url))
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // remaining inline links → their text
    .replace(/\s+/g, " ")
    .trim();
}

export function parseChangelog(raw: string): ReleaseEntry[] {
  const entries: ReleaseEntry[] = [];
  let entry: ReleaseEntry | null = null;
  let section: ReleaseSection | null = null;

  for (const line of raw.split(/\r?\n/)) {
    if (TOP_HEADING.test(line)) {
      const version = VERSION_HEADING.exec(line)?.[1];
      section = null;
      // A non-version h1/h2 (the "# Changelog" preamble) closes the open entry.
      if (!version) {
        entry = null;
        continue;
      }
      entry = { version, date: DATE.exec(line)?.[1] ?? null, sections: [] };
      entries.push(entry);
      continue;
    }
    if (!entry) continue;

    const heading = SECTION_HEADING.exec(line);
    if (heading) {
      section = { title: heading[1], items: [] };
      entry.sections.push(section);
      continue;
    }

    const bullet = BULLET.exec(line);
    if (!bullet) continue;
    const text = cleanItem(bullet[1]);
    if (!text) continue;
    if (!section) {
      section = { title: UNGROUPED, items: [] };
      entry.sections.push(section);
    }
    section.items.push(text);
  }

  return entries.filter((e) => e.sections.some((s) => s.items.length > 0));
}

export interface InlinePart {
  text: string;
  bold: boolean;
  /** A `code span`: shown as code, nothing inside it is read as markup. */
  code?: boolean;
}

// **bold**: the markers touch text on the inside and have no third asterisk on the
// outside, so "***x***", "** **" and a lone "**" stay as typed. (The outside check is done
// by hand: a regex lookbehind fails to parse in older macOS web views.)
const BOLD = /\*\*(?=[^\s*])([^]*?[^\s*])\*\*/g;
const CODE = /`([^`]+)`/g;

function boldRuns(text: string, parts: InlinePart[]): void {
  let last = 0;
  for (const match of text.matchAll(BOLD)) {
    const at = match.index ?? 0;
    const end = at + match[0].length;
    if (text[at - 1] === "*" || text[end] === "*") continue;
    if (at > last) parts.push({ text: text.slice(last, at), bold: false });
    parts.push({ text: match[1], bold: true });
    last = end;
  }
  if (last < text.length) parts.push({ text: text.slice(last), bold: false });
}

/**
 * Splits a bullet into plain, bold and code runs. semantic-release writes the
 * commit scope as `**retrieve:**`; shown as text, the asterisks read as noise.
 * Code spans are taken out first, so a glob in backticks is never read as bold.
 */
export function inlineParts(item: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let last = 0;
  for (const match of item.matchAll(CODE)) {
    const at = match.index ?? 0;
    boldRuns(item.slice(last, at), parts);
    parts.push({ text: match[1], bold: false, code: true });
    last = at + match[0].length;
  }
  boldRuns(item.slice(last), parts);
  return parts;
}

/** Semver-ish compare: numeric core, then prerelease (a release outranks its prereleases). */
export function compareVersions(a: string, b: string): number {
  const [coreA, preA = ""] = a.split("-", 2);
  const [coreB, preB = ""] = b.split("-", 2);
  const partsA = coreA.split(".");
  const partsB = coreB.split(".");
  for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
    const na = Number(partsA[i] ?? 0);
    const nb = Number(partsB[i] ?? 0);
    if (na !== nb) return na < nb ? -1 : 1;
  }
  if (preA === preB) return 0;
  if (!preA) return 1;
  if (!preB) return -1;
  return preA < preB ? -1 : 1;
}

/** True when `current` is a newer version than the one last shown to the user. */
export function isNewVersion(lastSeen: string, current: string): boolean {
  if (!lastSeen || !current) return false;
  return compareVersions(current, lastSeen) > 0;
}

/** Releases the user hasn't seen yet: (lastSeen, current], newest first. */
export function releasesSince(
  entries: ReleaseEntry[],
  lastSeen: string,
  current: string,
): ReleaseEntry[] {
  if (!isNewVersion(lastSeen, current)) return [];
  return entries
    .filter(
      (e) => compareVersions(e.version, lastSeen) > 0 && compareVersions(e.version, current) <= 0,
    )
    .sort((a, b) => compareVersions(b.version, a.version));
}
