import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NoteText } from "./WhatsNew";

describe("NoteText", () => {
  it("shows the commit scope in bold and no asterisks", () => {
    const { container } = render(<NoteText item="**retrieve:** close the review findings in the source excerpts" />);
    expect(container.querySelector("strong")?.textContent).toBe("retrieve:");
    expect(container.textContent).toBe("retrieve: close the review findings in the source excerpts");
    expect(container.textContent).not.toContain("*");
  });

  it("shows a code span as code, with nothing inside it read as bold", () => {
    const { container } = render(<NoteText item="glob `**/*.ts` matches" />);
    expect(container.querySelector("code")?.textContent).toBe("**/*.ts");
    expect(container.querySelector("strong")).toBeNull();
  });
});
