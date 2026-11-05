// Portfolio: clicking an axis column filters the priority list to that axis,
// shows it where the person is looking, and clicking again clears it.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderScreen } from "./test/renderScreen";

vi.mock("./lib/ipc", () => import("./test/ipcMock"));

const { resetIpcState } = await import("./test/ipcMock");

beforeEach(() => {
  resetIpcState();
});

const column = (name: RegExp) => screen.findByRole("button", { name });
const listTitles = () =>
  screen.getAllByRole("checkbox").map((c) => c.getAttribute("aria-label")?.replace("Mark resolved: ", ""));

describe("axis column filter", () => {
  it("filters the priority list to the clicked axis and clears again", async () => {
    const user = userEvent.setup();
    renderScreen("/portfolio");

    const outdated = await column(/Filter priority list to Outdated tech/);
    expect(listTitles()).toEqual(["No test suite", "No CI workflow", "react 17 → 19"]);
    expect(outdated).toHaveAttribute("aria-pressed", "false");

    await user.click(outdated);

    expect(outdated).toHaveAttribute("aria-pressed", "true");
    expect(listTitles()).toEqual(["react 17 → 19"]);
    expect(screen.getByText("1 open")).toBeInTheDocument();
    expect(screen.getByText(/list below shows Outdated tech only/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /clear axis filter/ }));

    expect(outdated).toHaveAttribute("aria-pressed", "false");
    expect(listTitles()).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /clear axis filter/ })).not.toBeInTheDocument();
  });

  it("clears when the same column is clicked a second time", async () => {
    const user = userEvent.setup();
    renderScreen("/portfolio");
    const missing = await column(/Filter priority list to Missing pieces/);

    await user.click(missing);
    expect(listTitles()).toEqual(["No test suite", "No CI workflow"]);
    await user.click(missing);

    expect(listTitles()).toHaveLength(3);
  });

  it("switches straight from one column to another", async () => {
    const user = userEvent.setup();
    renderScreen("/portfolio");

    await user.click(await column(/Filter priority list to Missing pieces/));
    await user.click(screen.getByRole("button", { name: /Filter priority list to Outdated tech/ }));

    expect(listTitles()).toEqual(["react 17 → 19"]);
  });

  it("says so when the chosen axis has nothing open", async () => {
    const user = userEvent.setup();
    renderScreen("/portfolio");

    await user.click(await column(/Filter priority list to Bloat/));

    expect(screen.getByText(/Nothing open on Bloat/)).toBeInTheDocument();
    expect(screen.getByText("0 open")).toBeInTheDocument();
  });

  it("brings the filtered list into view, since it sits below the heatmap", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const user = userEvent.setup();
    renderScreen("/portfolio");

    await user.click(await column(/Filter priority list to Outdated tech/));

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    const target = scrollIntoView.mock.contexts[0] as HTMLElement;
    expect(within(target).getByText(/Priority action list/)).toBeInTheDocument();

    // Clearing does not yank the page around.
    await user.click(screen.getByRole("button", { name: /clear axis filter/ }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("marks the active column and fades the others", async () => {
    const user = userEvent.setup();
    renderScreen("/portfolio");
    await user.click(await column(/Filter priority list to Outdated tech/));

    const cellInFilteredColumn = screen.getByRole("button", { name: /orbit-api · Outdated tech/ });
    const cellElsewhere = screen.getByRole("button", { name: /orbit-api · Missing pieces/ });
    expect(cellInFilteredColumn.style.opacity).toBe("");
    expect(cellElsewhere.style.opacity).toBe("0.4");
  });
});
