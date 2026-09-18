// Shared axe-core runner for the Vitest suite.
//
// Scope: the rules that a static DOM in jsdom can actually decide. One is
// switched off on purpose — color-contrast: vitest runs with `css: false` and
// jsdom does no layout, so axe has no rendered colors to measure and would
// report "incomplete" rather than a pass either way. Contrast lives in the
// design tokens (index.css); check it in a real browser.
//
// Everything else stays on, `region` included: screens are mounted inside the
// Shell's <main>/<aside> landmarks, so the rule is meaningful here.

import { axe, type JestAxeConfigureOptions } from "jest-axe";

// @types/jest-axe nests its own axe-core types, which are not assignable to
// the ones the top-level axe-core ships. Derive the result type from `axe`
// itself so there is only one of them.
type AxeResults = Awaited<ReturnType<typeof axe>>;

const BASE: JestAxeConfigureOptions = {
  rules: {
    "color-contrast": { enabled: false },
  },
};

/** Run axe over a rendered container with the suite's shared rule set. */
export async function checkA11y(
  container: Element,
  options?: JestAxeConfigureOptions,
): Promise<AxeResults> {
  return axe(container, {
    ...BASE,
    ...options,
    rules: { ...BASE.rules, ...(options?.rules ?? {}) },
  });
}

/** Compact "rule: node" lines — the default axe dump is unreadable in CI logs. */
export function summarize(results: AxeResults): string {
  return results.violations
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)
    .join("\n");
}
