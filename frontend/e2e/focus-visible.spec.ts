import { test, expect } from "@playwright/test";

// The Vitest side asserts the stylesheet still declares a ring and that no
// rule suppresses one (src/a11y.focus.test.ts). Whether the ring is actually
// painted is a rendering question, so it is answered here, in a browser with
// the real cascade — which is where the original bug hid: `.tinput`'s
// `outline: none` beat the `:focus-visible` rule on specificity ties, and
// nothing in the DOM showed it.

type Ring = { tag: string; cls: string; style: string; width: number; color: string };

async function ringOnFocused(page: import("@playwright/test").Page): Promise<Ring | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body || el === document.documentElement) return null;
    const s = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      cls: el.className || "",
      style: s.outlineStyle,
      width: parseFloat(s.outlineWidth) || 0,
      color: s.outlineColor,
    };
  });
}

test("every keyboard stop on the first screen draws a ring", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const ring = await ringOnFocused(page);
    if (!ring) continue;
    seen.push(`${ring.tag}.${ring.cls}`);
    expect(ring.style, `${ring.tag}.${ring.cls} outline-style`).not.toBe("none");
    expect(ring.width, `${ring.tag}.${ring.cls} outline-width`).toBeGreaterThanOrEqual(2);
    expect(ring.color, `${ring.tag}.${ring.cls} outline-color`).not.toBe("rgba(0, 0, 0, 0)");
  }
  expect(seen.length).toBeGreaterThan(0);
});

// Text fields match :focus-visible even on programmatic focus, so these can be
// probed directly instead of tabbed to — several only exist on screens the web
// preview cannot reach without the desktop shell.
test.describe("input classes keep their ring", () => {
  for (const cls of ["tinput", "topsearch", "taginput"]) {
    test(`.${cls}`, async ({ page }) => {
      await page.goto("/");
      const ring = await page.evaluate((className) => {
        const shell = document.createElement("div");
        shell.className = className === "tinput" ? "" : className;
        const input = document.createElement("input");
        input.className = className === "tinput" ? className : "";
        (className === "tinput" ? document.body : shell).appendChild(input);
        if (className !== "tinput") document.body.appendChild(shell);
        input.focus();
        const s = getComputedStyle(input);
        const wrap = shell.parentElement ? getComputedStyle(shell) : null;
        const out = {
          style: s.outlineStyle,
          width: parseFloat(s.outlineWidth) || 0,
          // For the borderless shells the affordance is on the wrapper.
          shellShadow: wrap?.boxShadow ?? "none",
          shellBorder: wrap?.borderColor ?? "",
        };
        input.remove();
        shell.remove();
        return out;
      }, cls);

      expect(ring.style, `.${cls} outline-style`).not.toBe("none");
      expect(ring.width, `.${cls} outline-width`).toBeGreaterThanOrEqual(2);
    });
  }
});

test("the ring color is defined in both themes", async ({ page }) => {
  await page.goto("/");
  for (const theme of ["dark", "light"] as const) {
    const color = await page.evaluate((t) => {
      document.documentElement.setAttribute("data-theme", t);
      return getComputedStyle(document.documentElement).getPropertyValue("--focus").trim();
    }, theme);
    expect(color, `--focus in ${theme}`).toMatch(/^#[0-9a-f]{3,8}$/i);
  }
});
