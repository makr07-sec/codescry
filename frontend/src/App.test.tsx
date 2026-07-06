import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";
import { en } from "./i18n/en";

describe("App", () => {
  it("boots into onboarding outside the desktop shell", async () => {
    render(<App />);
    // Web preview (no Tauri): first run lands on onboarding step 1.
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
    });
    expect(screen.getByText(en.onboarding.welcomeTitle)).toBeDefined();
    expect(screen.getByRole("button", { name: /choose projects folder/i })).toBeDefined();
  });
});

describe("health score model", () => {
  // Mirrors the deterministic banding in src-tauri (spec §7).
  it.each([
    [0, "At risk"],
    [49, "At risk"],
    [50, "Fair"],
    [79, "Fair"],
    [80, "Healthy"],
    [100, "Healthy"],
  ])("bands %i as %s", async (score, band) => {
    const { bandLabel } = await import("./lib/format");
    expect(bandLabel(score as number)).toBe(band);
  });
});
