import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LiveMessage } from "./LiveMessage";

describe("LiveMessage", () => {
  it("keeps an empty alert region in the page when there is no message", () => {
    render(<LiveMessage kind="error" />);
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("fills the same region when a message arrives", () => {
    const { rerender } = render(<LiveMessage kind="error" />);
    const region = screen.getByRole("alert");

    rerender(<LiveMessage kind="error">Enter a valid amount.</LiveMessage>);

    expect(screen.getByRole("alert")).toBe(region);
    expect(region).toHaveTextContent("Enter a valid amount.");
  });

  it("uses a polite status region for non-error messages", () => {
    render(<LiveMessage kind="status">Saved.</LiveMessage>);
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
  });

  it("can be referenced by a field through its id", () => {
    render(
      <LiveMessage kind="error" id="price-error">
        Too low.
      </LiveMessage>,
    );
    expect(screen.getByRole("alert")).toHaveAttribute("id", "price-error");
  });
});
