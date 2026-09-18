// Focus-ring regression guard.
//
// The app's ring is one `:focus-visible` rule near the top of index.css. Any
// component rule that says `outline: none` beats it — same specificity, later
// in the file — and does so silently: the control still works, it just stops
// showing where focus is. That is exactly what had happened to `.tinput`,
// `.topsearch input` and `.taginput input`, so the shape of the bug is worth
// a test rather than a code review.
//
// Whether the ring is actually painted is a rendering question and belongs in
// the browser: see e2e/focus-visible.spec.ts.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Read from disk: vitest runs with `css: false`, so importing the stylesheet
// (even as `?raw`) hands back an empty string.
const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf-8");

/** Strip comments so a documented `outline: none` in prose is not a hit. */
const code = css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("focus rings", () => {
  it("declares one keyboard focus ring", () => {
    expect(code).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--focus\)/);
  });

  it("defines --focus in both themes", () => {
    const dark = code.slice(0, code.indexOf('[data-theme="light"]'));
    const light = code.slice(code.indexOf('[data-theme="light"]'));
    expect(dark).toMatch(/--focus:\s*#[0-9a-f]{3,8}/i);
    expect(light).toMatch(/--focus:\s*#[0-9a-f]{3,8}/i);
  });

  it("never suppresses an outline outside a :focus-visible rule of its own", () => {
    // Collect every rule whose body kills the outline.
    const offenders: string[] = [];
    const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
    for (let m = ruleRe.exec(code); m !== null; m = ruleRe.exec(code)) {
      const [, selector, body] = m;
      if (!/outline:\s*(none|0)\b/.test(body)) continue;
      offenders.push(selector.trim());
    }
    expect(offenders).toEqual([]);
  });

  it("gives every input shell a focus-within affordance", () => {
    // These wrap a borderless input, so the ring has to land on the wrapper.
    for (const shell of [".topsearch", ".taginput"]) {
      expect(code).toContain(`${shell}:focus-within`);
    }
  });
});
