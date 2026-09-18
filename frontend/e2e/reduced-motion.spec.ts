import { test, expect } from "@playwright/test";

// prefers-reduced-motion must switch looping decoration off outright, not just
// speed it up — an `infinite` animation at 0.01ms still re-runs forever. So the
// assertions read animation-name, not animation-duration.

type Probe = { name: string; iterations: string; opacity: string; background: string };

// The shimmer/pulse skeletons only mount mid-run, so probe the stylesheet
// directly by mounting a bare element with the class into the loaded app.
async function probeClass(page: import("@playwright/test").Page, cls: string): Promise<Probe> {
  return page.evaluate((className) => {
    const el = document.createElement("div");
    el.className = className;
    document.body.appendChild(el);
    const s = getComputedStyle(el);
    const out = {
      name: s.animationName,
      iterations: s.animationIterationCount,
      opacity: s.opacity,
      background: s.backgroundImage,
    };
    el.remove();
    return out;
  }, cls);
}

test.describe("reduced motion honored", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("model/skeleton shimmer and run pulse stop with static states", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/#\/welcome$/);

    const shimmer = await probeClass(page, "shimmer");
    expect(shimmer.name).toBe("none");
    expect(shimmer.background).toBe("none"); // gradient swapped for flat --line

    const pulse = await probeClass(page, "pulse");
    expect(pulse.name).toBe("none");
    expect(pulse.opacity).toBe("1"); // instant end state, not mid-fade
  });

  test("landing marquee and scan spinner stop unrotated", async ({ page }) => {
    await page.goto("/landing.html");

    const marquee = page.locator(".marq-t");
    await expect(marquee).toHaveCount(1);
    expect(await marquee.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    expect(await marquee.evaluate((el) => getComputedStyle(el).transform)).toBe("none");

    const spinner = page.locator(".ro-spin").first();
    expect(await spinner.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    expect(await spinner.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  });
});

test.describe("motion on by default", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  // Guards the selectors above: if a class is renamed the reduce tests would
  // pass vacuously on a `none` default.
  test("shimmer and marquee animate when no preference is set", async ({ page }) => {
    await page.goto("/");
    expect((await probeClass(page, "shimmer")).name).toBe("shim");

    await page.goto("/landing.html");
    expect(await page.locator(".marq-t").evaluate((el) => getComputedStyle(el).animationName)).toBe("marq");
    expect(await page.locator(".ro-spin").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("spin");
  });
});
