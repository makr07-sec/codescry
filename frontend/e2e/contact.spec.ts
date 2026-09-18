import { test, expect } from "@playwright/test";

// The contact page has no backend behind it: the composer builds a GitHub issue
// URL or a mailto and hands it off. These tests pin that contract — a form that
// silently posted somewhere would be a privacy regression, not a bug.

test.beforeEach(async ({ context, page }) => {
  // The composer hands its URL to github.com; stub the host so the suite never
  // needs the network and the popup settles on a URL we can assert against.
  await context.route(/github\.com/, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<html></html>" }),
  );
  await page.goto("/contact.html");
});

test("contact page renders both channels", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/say/i);
  await expect(page.getByRole("link", { name: /open an issue/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /email the maintainer/i })).toBeVisible();
});

test("composer refuses an empty draft", async ({ page }) => {
  await page.getByRole("button", { name: /github issue/i }).click();
  await expect(page.locator("[data-c-err]")).toBeVisible();
});

test("composer opens a prefilled GitHub issue", async ({ page, context }) => {
  await page.locator("#c-subject").fill("Scan queue stays paused");
  await page.locator("#c-message").fill("Resume does nothing after Pause.");
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("button", { name: /github issue/i }).click(),
  ]);
  await popup.waitForLoadState("domcontentloaded");
  const url = new URL(popup.url());
  expect(url.host).toBe("github.com");
  expect(url.searchParams.get("template")).toBe("bug_report.yml");
  expect(url.searchParams.get("title")).toBe("Scan queue stays paused");
  expect(url.searchParams.get("what-happened")).toBe("Resume does nothing after Pause.");
  await popup.close();
});

test("a security report is routed to email only", async ({ page }) => {
  await page.locator("#c-topic").selectOption("security");
  await expect(page.getByRole("button", { name: /github issue/i })).toBeDisabled();
  await expect(page.locator("[data-c-route]")).toContainText(/email only/i);
});
