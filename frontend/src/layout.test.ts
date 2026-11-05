// jsdom has no layout engine, so the "one scrollbar" guarantee is pinned at the
// CSS source. The failure it guards against: visually hidden text (.sr-only is
// position:absolute) with no positioned ancestor is placed against the page, at
// its flow position. In a long list that stretches the document past the
// 100vh shell, which shows as a second scrollbar next to the content's and an
// empty dark area under the app.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "index.css"), "utf-8");

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`no rule for ${selector}`);
  return match[1];
}

describe("shell layout", () => {
  it("clips the shell to the window, so only .content scrolls", () => {
    const app = rule(".app");
    expect(app).toMatch(/height:\s*100vh/);
    expect(app).toMatch(/overflow:\s*hidden/);
    expect(rule(".content")).toMatch(/overflow-y:\s*auto/);
  });

  it("gives visually hidden text a positioned ancestor inside the shell", () => {
    expect(rule(".sr-only")).toMatch(/position:\s*absolute/);
    expect(rule(".app")).toMatch(/position:\s*relative/);
    expect(rule(".content")).toMatch(/position:\s*relative/);
  });
});
