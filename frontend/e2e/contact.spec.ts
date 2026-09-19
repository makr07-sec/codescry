import { test, expect } from "@playwright/test";

// The contact page has no backend behind it: the composer builds a mailto: and
// hands it off. These tests pin that contract — a form that silently posted
// somewhere would be a privacy regression, not a bug.
//
// Email-only since 2026-09-19 (TODO §4): the repo is private, so there is no
// public issue tracker. Nothing on this page may point at one.

test.beforeEach(async ({ page }) => {
  await page.goto("/contact.html");
});

test("contact page offers email as the only channel", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/say/i);
  await expect(page.getByRole("link", { name: /email the maintainer/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /open an issue/i })).toHaveCount(0);
});

test("no link anywhere on the page points at a GitHub issue tracker", async ({ page }) => {
  const hrefs = await page.locator("a[href]").evaluateAll((els) =>
    els.map((e) => (e as HTMLAnchorElement).getAttribute("href") ?? ""),
  );
  expect(hrefs.filter((h) => /github\.com\/.*\/issues/i.test(h))).toEqual([]);
});

test("composer refuses an empty draft", async ({ page }) => {
  await page.getByRole("link", { name: /send as email/i }).click();
  await expect(page.locator("[data-c-err]")).toBeVisible();
});

test("composer builds a prefilled mailto from the draft", async ({ page }) => {
  await page.locator("#c-subject").fill("Scan queue stays paused");
  await page.locator("#c-message").fill("Resume does nothing after Pause.");

  const href = await page.getByRole("link", { name: /send as email/i }).getAttribute("href");
  expect(href).toBeTruthy();
  const url = new URL(href!);
  expect(url.protocol).toBe("mailto:");
  expect(url.pathname).toBe("support@codescry.app");
  expect(url.searchParams.get("subject")).toBe("[Bug report] Scan queue stays paused");
  expect(url.searchParams.get("body")).toBe("Resume does nothing after Pause.");
});

test("a security report is tagged so it never lands in the general pile", async ({ page }) => {
  await page.locator("#c-topic").selectOption("security");
  await page.locator("#c-subject").fill("Token readable in logs");
  await page.locator("#c-message").fill("Details.");

  const href = await page.getByRole("link", { name: /send as email/i }).getAttribute("href");
  expect(new URL(href!).searchParams.get("subject")).toBe("[SECURITY] Token readable in logs");
  await expect(page.locator("[data-c-route]")).toContainText(/security/i);
});
