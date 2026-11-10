import { describe, expect, it } from "vitest";
import {
  compareVersions,
  inlineParts,
  isNewVersion,
  parseChangelog,
  releasesSince,
} from "./changelog";

// Shaped exactly like the semantic-release output in CHANGELOG.md.
const SAMPLE = `# [1.1.0](https://github.com/o/r/compare/v1.0.0...v1.1.0) (2026-06-13)


### Features

* HelveticOAuth — template stub ([#19](https://github.com/o/r/issues/19)) ([f20676e](https://github.com/o/r/commit/f20676e))

## [1.0.1](https://github.com/o/r/compare/v1.0.0...v1.0.1) (2026-06-12)


### Bug Fixes

* stop the scan queue leaking a worker ([abc1234](https://github.com/o/r/commit/abc1234))

# 1.0.0 (2026-06-11)


### Features

* scaffold canonical desktop + mobile app template ([d0a3190](https://github.com/o/r/commit/d0a3190))

# Changelog

Maintained automatically by [semantic-release](https://github.com/semantic-release/semantic-release).

<!-- semantic-release will insert released versions above this line. -->
`;

describe("parseChangelog", () => {
  const entries = parseChangelog(SAMPLE);

  it("reads every released version, newest first", () => {
    expect(entries.map((e) => e.version)).toEqual(["1.1.0", "1.0.1", "1.0.0"]);
  });

  it("keeps the release date", () => {
    expect(entries[0].date).toBe("2026-06-13");
  });

  it("groups bullets under their section and strips link noise", () => {
    expect(entries[0].sections).toEqual([
      { title: "Features", items: ["HelveticOAuth — template stub"] },
    ]);
    expect(entries[1].sections[0]).toEqual({
      title: "Bug Fixes",
      items: ["stop the scan queue leaking a worker"],
    });
  });

  it("ignores the non-version preamble heading", () => {
    expect(
      entries.some((e) =>
        e.sections.some((s) => s.items.some((i) => i.includes("Maintained"))),
      ),
    ).toBe(false);
  });

  it("survives an empty or note-less changelog", () => {
    expect(parseChangelog("")).toEqual([]);
    expect(parseChangelog("# Changelog\n\nNothing released yet.\n")).toEqual(
      [],
    );
  });
});

describe("compareVersions", () => {
  it.each([
    ["1.0.0", "1.0.0", 0],
    ["1.0.1", "1.0.0", 1],
    ["1.0.0", "1.1.0", -1],
    ["2.0.0", "10.0.0", -1],
    ["1.0.0", "1.0.0-beta.1", 1],
    ["1.0.0-beta.1", "1.0.0-beta.2", -1],
  ])("%s vs %s → %i", (a, b, want) => {
    expect(compareVersions(a as string, b as string)).toBe(want);
  });
});

describe("isNewVersion", () => {
  it("is false on a fresh install (nothing seen yet)", () => {
    expect(isNewVersion("", "1.1.0")).toBe(false);
  });
  it("is false when unchanged or downgraded", () => {
    expect(isNewVersion("1.1.0", "1.1.0")).toBe(false);
    expect(isNewVersion("1.1.0", "1.0.0")).toBe(false);
  });
  it("is true after an upgrade", () => {
    expect(isNewVersion("1.0.0", "1.1.0")).toBe(true);
  });
});

describe("releasesSince", () => {
  const entries = parseChangelog(SAMPLE);

  it("includes every release between last-seen (exclusive) and current (inclusive)", () => {
    expect(
      releasesSince(entries, "1.0.0", "1.1.0").map((e) => e.version),
    ).toEqual(["1.1.0", "1.0.1"]);
  });

  it("stops at the running version — unreleased future entries stay hidden", () => {
    expect(
      releasesSince(entries, "1.0.0", "1.0.1").map((e) => e.version),
    ).toEqual(["1.0.1"]);
  });

  it("returns nothing when the version did not move", () => {
    expect(releasesSince(entries, "1.1.0", "1.1.0")).toEqual([]);
    expect(releasesSince(entries, "", "1.1.0")).toEqual([]);
  });

  it("returns nothing rather than throwing when notes are missing for the jump", () => {
    expect(releasesSince(entries, "1.1.0", "1.2.0")).toEqual([]);
  });
});

describe("inlineParts", () => {
  it("turns the commit scope into a bold run", () => {
    expect(inlineParts("**retrieve:** close the review findings")).toEqual([
      { text: "retrieve:", bold: true },
      { text: " close the review findings", bold: false },
    ]);
  });

  it("keeps plain text and an unpaired marker as typed", () => {
    expect(inlineParts("plain text")).toEqual([
      { text: "plain text", bold: false },
    ]);
    expect(inlineParts("a ** b")).toEqual([{ text: "a ** b", bold: false }]);
  });

  it("leaves stray and triple asterisks, and bold around nothing, as typed", () => {
    expect(inlineParts("***breaking*** drop v1")).toEqual([
      { text: "***breaking*** drop v1", bold: false },
    ]);
    expect(inlineParts("use ** ** as separator")).toEqual([
      { text: "use ** ** as separator", bold: false },
    ]);
  });

  it("never reads bold inside a code span", () => {
    expect(
      inlineParts("**ci:** glob `**/*.ts` now matches **all** files"),
    ).toEqual([
      { text: "ci:", bold: true },
      { text: " glob ", bold: false },
      { text: "**/*.ts", bold: false, code: true },
      { text: " now matches ", bold: false },
      { text: "all", bold: true },
      { text: " files", bold: false },
    ]);
  });

  it("handles bold in the middle and at the end", () => {
    expect(inlineParts("one **two** three **four**")).toEqual([
      { text: "one ", bold: false },
      { text: "two", bold: true },
      { text: " three ", bold: false },
      { text: "four", bold: true },
    ]);
  });
});

// Shaped like the hand-written docs/RELEASE_NOTES.md the app ships.
const USER_NOTES = `# Codescry release notes

What changed in each version of Codescry, newest first.

## 1.5.2 (2026-11-08)

### Fixed

- "What's new" shows headings in bold.

## 1.5.1 (2026-11-06)

### Changes

- Behind-the-scenes improvements; nothing changes for you.
`;

describe("parseChangelog on the hand-written release notes", () => {
  it("reads plain version headings, dates and sections", () => {
    expect(parseChangelog(USER_NOTES)).toEqual([
      {
        version: "1.5.2",
        date: "2026-11-08",
        sections: [
          { title: "Fixed", items: ['"What\'s new" shows headings in bold.'] },
        ],
      },
      {
        version: "1.5.1",
        date: "2026-11-06",
        sections: [
          {
            title: "Changes",
            items: ["Behind-the-scenes improvements; nothing changes for you."],
          },
        ],
      },
    ]);
  });

  it("ships docs/RELEASE_NOTES.md as dated entries with notes, newest first", () => {
    const shipped = __RELEASE_NOTES__;
    expect(shipped.length).toBeGreaterThan(0);
    for (const entry of shipped) {
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.sections.flatMap((s) => s.items).length).toBeGreaterThan(0);
    }
    const versions = shipped.map((e) => e.version);
    expect([...versions].sort((a, b) => compareVersions(b, a))).toEqual(
      versions,
    );
    expect(new Set(versions).size).toBe(versions.length);
  });
});
