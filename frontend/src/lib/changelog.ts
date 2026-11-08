// CHANGELOG.md → structured release notes for the "What's new" modal.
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

// semantic-release writes "# [1.1.0](compare-url) (2026-06-13)" for minor/major
// and "## [1.0.1](...) (date)" for patches; "### Features" groups the bullets.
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
}

/**
 * Splits a bullet into plain and bold runs. semantic-release writes the commit
 * scope as `**retrieve:**`; shown as text, the asterisks read as noise. An
 * unpaired `**` stays as typed.
 */
export function inlineParts(item: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const BOLD = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (let match = BOLD.exec(item); match; match = BOLD.exec(item)) {
    if (match.index > last) parts.push({ text: item.slice(last, match.index), bold: false });
    parts.push({ text: match[1], bold: true });
    last = match.index + match[0].length;
  }
  if (last < item.length) parts.push({ text: item.slice(last), bold: false });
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
