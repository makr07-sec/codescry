import { test, expect } from "@playwright/test";

// The web build is the same SPA the Tauri shell loads. Without the shell it
// boots into onboarding (web preview) — the chrome must still render.

test("app boots into onboarding", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /choose projects folder/i })).toBeVisible();
});

test("landing page renders with OS-aware download", async ({ page }) => {
  await page.goto("/landing.html");
  await expect(page.getByRole("link", { name: /download for/i }).first()).toBeVisible();
  await expect(page.locator("#privacy")).toContainText(/never leaves/i);
});
