// Keyboard reachability for the two densest controls: the run picker (a modal
// with two single-select groups) and the projects table (sortable headers,
// click-through rows, multi-select).
//
// Everything here is asserted through real key events, not by reading props:
// a control that "has a handler" but never receives focus is still unusable.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderScreen } from "./test/renderScreen";

vi.mock("./lib/ipc", () => import("./test/ipcMock"));

const { resetIpcState } = await import("./test/ipcMock");

beforeEach(() => {
  resetIpcState();
});

const railRunButton = () =>
  within(screen.getByRole("complementary")).getByRole("button", { name: /run/i });

async function openPicker(user: ReturnType<typeof userEvent.setup>) {
  await user.click(railRunButton());
  return screen.findByRole("dialog");
}

describe("run picker keyboard navigation", () => {
  it("moves focus into the dialog on open and back to the trigger on close", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());

    const trigger = railRunButton();
    const dialog = await openPicker(user);
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps Tab inside the dialog", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());
    const dialog = await openPicker(user);

    // More presses than there are stops, so a leak would show up as focus
    // landing on the table behind the scrim.
    for (let i = 0; i < 14; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it("gives the scope group one tab stop and moves with arrows", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());
    const dialog = await openPicker(user);

    const scope = within(dialog).getByRole("radiogroup", { name: /scope/i });
    const [all, one] = within(scope).getAllByRole("radio");
    expect(all).toHaveAttribute("aria-checked", "true");

    // Only the checked option is a tab stop — the group is one stop, not two.
    expect(all).toHaveAttribute("tabindex", "0");
    expect(one).toHaveAttribute("tabindex", "-1");

    all.focus();
    await user.keyboard("{ArrowRight}");
    expect(one).toHaveAttribute("aria-checked", "true");
    expect(document.activeElement).toBe(one);

    await user.keyboard("{ArrowLeft}");
    expect(all).toHaveAttribute("aria-checked", "true");
    expect(document.activeElement).toBe(all);
  });

  it("walks the axis group with arrows, Home and End", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());
    const dialog = await openPicker(user);

    const axisGroup = within(dialog).getByRole("radiogroup", { name: /^axis$/i });
    expect(axisGroup).toHaveAttribute("aria-orientation", "vertical");
    const options = within(axisGroup).getAllByRole("radio");
    // "All axes" plus the five axes.
    expect(options).toHaveLength(6);
    expect(options[0]).toHaveAttribute("aria-checked", "true");

    options[0].focus();
    await user.keyboard("{ArrowDown}");
    expect(options[1]).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{End}");
    expect(options[5]).toHaveAttribute("aria-checked", "true");
    expect(document.activeElement).toBe(options[5]);

    await user.keyboard("{Home}");
    expect(options[0]).toHaveAttribute("aria-checked", "true");
  });

  it("can pick a project and start a run without a pointer", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());
    const dialog = await openPicker(user);

    const scope = within(dialog).getByRole("radiogroup", { name: /scope/i });
    within(scope).getAllByRole("radio")[0].focus();
    await user.keyboard("{ArrowRight}"); // → "One project"

    const list = await within(dialog).findByRole("group", { name: /one project/i });
    const box = within(list).getAllByRole("checkbox")[0];
    box.focus();
    await user.keyboard(" ");
    expect(box).toBeChecked();

    // Run is gated on a selection; it is now reachable and enabled.
    const run = within(dialog).getByRole("button", { name: /^▶?\s*run$/i });
    expect(run).toBeEnabled();
    await user.keyboard("{Enter}");
  });
});

// axe does not flag a role="radiogroup" full of plain buttons, but it is
// unusable: "button" with no selected state, and a Tab per option. This
// invariant catches the pattern wherever it reappears.
describe("every radiogroup behaves like one", () => {
  const routes = ["/", "/projects", "/portfolio", "/settings", "/about-me", "/run"];

  it.each(routes)("on %s", async (route) => {
    renderScreen(route);
    await waitFor(() => expect(screen.getAllByRole("heading").length).toBeGreaterThan(0));

    const groups = Array.from(document.querySelectorAll('[role="radiogroup"]'));
    for (const group of groups) {
      // Named, so it is not just "group" in a reader's landmark list.
      expect(group.getAttribute("aria-label") || group.getAttribute("aria-labelledby")).toBeTruthy();

      const children = Array.from(group.children);
      expect(children.length).toBeGreaterThan(0);
      children.forEach((c) => expect(c).toHaveAttribute("role", "radio"));
      children.forEach((c) => expect(c.getAttribute("aria-checked")).toMatch(/^(true|false)$/));

      // Exactly one checked option and exactly one tab stop, and the same one.
      const checked = children.filter((c) => c.getAttribute("aria-checked") === "true");
      const stops = children.filter((c) => c.getAttribute("tabindex") === "0");
      expect(checked).toHaveLength(1);
      expect(stops).toHaveLength(1);
      expect(stops[0]).toBe(checked[0]);
    }
  });

  it("covers the settings groups it claims to", async () => {
    const user = userEvent.setup();
    renderScreen("/settings");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: /settings/i })).toBeDefined());

    // Appearance holds theme and density.
    await user.click(screen.getByRole("button", { name: /^appearance$/i }));
    const theme = screen.getByRole("radiogroup", { name: /theme/i });
    const [dark, light] = within(theme).getAllByRole("radio");
    expect(dark).toHaveAttribute("aria-checked", "true");

    dark.focus();
    await user.keyboard("{ArrowRight}");
    expect(light).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radiogroup", { name: /density/i })).toBeDefined();
  });
});

describe("projects table keyboard navigation", () => {
  it("sorts from the header buttons and reports the state in aria-sort", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());

    const severity = screen.getByRole("columnheader", { name: /findings/i });
    const project = screen.getByRole("columnheader", { name: /project/i });
    expect(severity).toHaveAttribute("aria-sort", "descending");
    expect(project).toHaveAttribute("aria-sort", "none");

    // Reached and fired from the keyboard, not just clickable.
    const sortButton = within(project).getByRole("button");
    sortButton.focus();
    expect(document.activeElement).toBe(sortButton);
    await user.keyboard("{Enter}");

    expect(screen.getByRole("columnheader", { name: /project/i })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByRole("columnheader", { name: /findings/i })).toHaveAttribute("aria-sort", "none");

    // Space works too — it is a button, not a div with a click handler.
    const health = within(screen.getByRole("columnheader", { name: /health/i })).getByRole("button");
    health.focus();
    await user.keyboard(" ");
    expect(screen.getByRole("columnheader", { name: /health/i })).toHaveAttribute("aria-sort", "ascending");
  });

  it("opens a project report from the row's own tab stop", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());

    const rowLink = screen.getByRole("button", { name: "orbit-api" });
    rowLink.focus();
    expect(document.activeElement).toBe(rowLink);
    await user.keyboard("{Enter}");

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "orbit-api" })).toBeDefined();
    });
  });

  it("selects rows with Space and reaches the batch action", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());

    const box = screen.getByRole("checkbox", { name: /select orbit-api/i });
    box.focus();
    await user.keyboard(" ");
    expect(box).toBeChecked();

    expect(await screen.findByRole("button", { name: /scan 1 selected/i })).toBeEnabled();
  });

  it("leaves an unreadable project unselectable", async () => {
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());
    expect(screen.getByRole("checkbox", { name: /select vault-archive/i })).toBeDisabled();
    // No tab stop to a report that cannot be read.
    expect(screen.queryByRole("button", { name: "vault-archive" })).toBeNull();
  });

  it("switches view with arrows from a single tab stop", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());

    const group = screen.getByRole("radiogroup", { name: /view/i });
    const [table, grid] = within(group).getAllByRole("radio");
    expect(table).toHaveAttribute("aria-checked", "true");
    expect(grid).toHaveAttribute("tabindex", "-1");

    table.focus();
    await user.keyboard("{ArrowRight}");
    expect(grid).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());

    // Grid cards are buttons, so Space opens one.
    const card = screen.getByRole("button", { name: /orbit-api/i });
    card.focus();
    await user.keyboard(" ");
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "orbit-api" })).toBeDefined();
    });
  });

  it("reaches every cell control in the row by tabbing", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());

    screen.getByRole("checkbox", { name: /select orbit-api/i }).focus();
    const reached: string[] = [];
    for (let i = 0; i < 5; i++) {
      await user.tab();
      const el = document.activeElement as HTMLElement | null;
      if (el) reached.push(el.textContent ?? "");
    }
    // Row name first, then its tech chips — nothing in the row is skipped.
    expect(reached[0]).toBe("orbit-api");
    expect(reached.slice(1, 4)).toEqual(["react 19", "vite 8", "typescript 5.9"]);
  });
});
