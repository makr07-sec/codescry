import { test, expect, type Page } from "@playwright/test";

// The status page probes third-party hosts from the browser. Those probes are
// stubbed here so the suite never depends on npm/PyPI/NuGet/GitHub actually
// being up — a registry outage must not turn into a red build for us.
//
// The stub replaces window.fetch rather than using page.route: route
// interception rewrites the network layer for the whole page, and what we want
// to pin is the page's own classification and rendering, not Chromium's stack.
type Plan = Record<string, { status?: number; fail?: boolean }>;

async function stubProbes(page: Page, plan: Plan): Promise<void> {
  await page.addInitScript((rules: Plan) => {
    const original = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const match = Object.keys(rules).find((host) => url.includes(host));
      if (!match) return original(input, init);
      const rule = rules[match]!;
      // What a blocked or unreachable host actually throws in the browser.
      if (rule.fail) throw new TypeError("Failed to fetch");
      return new Response("", { status: rule.status ?? 200 });
    };
  }, plan);
}

const ALL_OK: Plan = {
  "github.com/makr07-sec/codescry-downloads": {},
  "ollama.com": {},
  "registry.npmjs.org": {},
  "pypi.org": {},
  "api.nuget.org": {},
};

test.describe("status page", () => {
  test("reports all endpoints reachable when every probe answers", async ({ page }) => {
    await stubProbes(page, ALL_OK);
    await page.goto("/status.html");

    await expect(page.locator("[data-banner]")).toHaveAttribute("data-state", "up");
    await expect(page.locator("[data-banner-text]")).toHaveText(/all external endpoints reachable/i);

    // One row per monitor, each with a pill and a heartbeat strip.
    await expect(page.locator(".st-row")).toHaveCount(6);
    await expect(page.locator('.st-pill[data-state="up"]')).toHaveCount(6);
    await expect(page.locator('[data-strip="npm"] .st-beat[data-state="up"]')).toHaveCount(1);
    await expect(page.locator("[data-checked]")).toHaveText(/last checked/i);
  });

  test("a failing endpoint colours the banner without claiming the service is down", async ({
    page,
  }) => {
    await stubProbes(page, { ...ALL_OK, "pypi.org": { fail: true } });
    await page.goto("/status.html");

    await expect(page.locator("[data-banner]")).toHaveAttribute("data-state", "down");
    await expect(page.locator("[data-banner-text]")).toHaveText(/unreachable from this browser/i);
    await expect(page.locator('[data-monitor="pypi"] .st-pill')).toHaveText(/unreachable/i);
    await expect(page.locator('[data-monitor="npm"] .st-pill')).toHaveText(/^reachable$/i);
    // The caveat is the whole point of the page — it must never be silently dropped.
    await expect(page.locator(".st-caveat")).toContainText(/not "the service is up"/i);
  });

  test("5xx reads as degraded, not down", async ({ page }) => {
    await stubProbes(page, { ...ALL_OK, "api.nuget.org": { status: 503 } });
    await page.goto("/status.html");

    await expect(page.locator("[data-banner]")).toHaveAttribute("data-state", "degraded");
    await expect(page.locator('[data-monitor="nuget"] .st-pill')).toHaveText(/degraded/i);
  });

  test("history persists in this browser and can be cleared", async ({ page }) => {
    await stubProbes(page, ALL_OK);
    await page.goto("/status.html");
    await expect(page.locator('[data-strip="npm"] .st-beat[data-state="up"]')).toHaveCount(1);

    // A manual re-check adds a second beat...
    await page.getByRole("button", { name: /re-check now/i }).click();
    await expect(page.locator('[data-strip="npm"] .st-beat[data-state="up"]')).toHaveCount(2);

    // ...which survives a reload, because it lives in localStorage.
    await page.reload();
    await expect(page.locator('[data-strip="npm"] .st-beat[data-state="up"]')).toHaveCount(3);
    await expect(page.locator('[data-monitor="npm"] .st-uptime')).toHaveText(/100% reachable/);

    await page.getByRole("button", { name: /clear this browser/i }).click();
    await expect(page.locator('[data-strip="npm"] .st-beat[data-state="up"]')).toHaveCount(0);
    await expect(page.locator('[data-monitor="npm"] .st-uptime')).toHaveText(/no history yet/);
    expect(await page.evaluate(() => window.localStorage.getItem("codescry.status.v1"))).toBeNull();
  });

  test("the page itself loads nothing from a third party", async ({ page }) => {
    // Fonts are bundled and there is no analytics on this entry: with the probes
    // stubbed, a status visit must touch the origin it was served from and
    // nothing else.
    const offOrigin: string[] = [];
    await stubProbes(page, ALL_OK);
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (url.hostname !== "localhost" && url.protocol !== "data:") offOrigin.push(req.url());
    });

    await page.goto("/status.html");
    await expect(page.locator("[data-banner]")).toHaveAttribute("data-state", "up");
    expect(offOrigin).toEqual([]);
  });
});
