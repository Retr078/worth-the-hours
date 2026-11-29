import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MAIN_CONTENT_ID, SkipLink } from "./SkipLink";

describe("SkipLink", () => {
  it("points at the main content", () => {
    render(<SkipLink />);
    expect(screen.getByRole("link", { name: /skip to main content/i })).toHaveAttribute(
      "href",
      `#${MAIN_CONTENT_ID}`,
    );
  });

  it("is the first thing a keyboard user reaches", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SkipLink />
        <a href="/other">Other</a>
      </>,
    );
    await user.tab();
    expect(screen.getByRole("link", { name: /skip to main content/i })).toHaveFocus();
  });
});
