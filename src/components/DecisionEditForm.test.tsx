import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/lib/result";
import type { Decision, Tag } from "@/lib/types";
import { DecisionEditForm } from "./DecisionEditForm";

const tags: Tag[] = [
  { id: "t-food", name: "Food" },
  { id: "t-fun", name: "Entertainment" },
];

const decision: Decision = {
  id: "d1",
  title: "Lunch",
  priceMinor: 1250,
  currency: "USD",
  tagId: "t-food",
  outcome: "buy",
  hourlyRateAtDecisionMinor: 2500,
  hoursCost: 0.5,
  createdAt: "2026-06-15T12:00:00.000Z",
};

function setup(onSave = vi.fn((): Result<Decision> => ok(decision))) {
  const onCancel = vi.fn();
  const user = userEvent.setup();
  render(<DecisionEditForm decision={decision} tags={tags} onSave={onSave} onCancel={onCancel} />);
  return { user, onSave, onCancel };
}

describe("DecisionEditForm", () => {
  it("starts with the saved values", () => {
    setup();
    expect(screen.getByLabelText("What is it?")).toHaveValue("Lunch");
    expect(screen.getByLabelText(/^Price/)).toHaveValue("12.50");
    expect(screen.getByLabelText("Currency")).toHaveValue("USD");
    expect(screen.getByLabelText("Tag")).toHaveValue("t-food");
    expect(screen.getByRole("radio", { name: "Bought" })).toBeChecked();
  });

  it("saves the edited values", async () => {
    const { user, onSave } = setup();

    await user.clear(screen.getByLabelText("What is it?"));
    await user.type(screen.getByLabelText("What is it?"), "Dinner");
    await user.clear(screen.getByLabelText(/^Price/));
    await user.type(screen.getByLabelText(/^Price/), "20");
    await user.selectOptions(screen.getByLabelText("Tag"), "t-fun");
    await user.click(screen.getByRole("radio", { name: "Skipped" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(onSave).toHaveBeenCalledWith({
      title: "Dinner",
      priceMinor: 2000,
      currency: "USD",
      tagId: "t-fun",
      outcome: "skip",
    });
  });

  it("reads the price in the chosen currency", async () => {
    const { user, onSave } = setup();
    await user.selectOptions(screen.getByLabelText("Currency"), "JPY");
    await user.clear(screen.getByLabelText(/^Price/));
    await user.type(screen.getByLabelText(/^Price/), "1500");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ currency: "JPY", priceMinor: 1500 }),
    );
  });

  it("marks the price invalid and links the error when it is not a number", async () => {
    const { user, onSave } = setup();
    await user.clear(screen.getByLabelText(/^Price/));
    await user.type(screen.getByLabelText(/^Price/), "abc");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(onSave).not.toHaveBeenCalled();
    const price = screen.getByLabelText(/^Price/);
    expect(price).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(/valid amount/i);
    expect(price.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
  });

  it("shows the error from a failed save and marks the title invalid when it is blank", async () => {
    const onSave = vi.fn((): Result<Decision> => fail("Title is required"));
    const { user } = setup(onSave);
    await user.clear(screen.getByLabelText("What is it?"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Title is required");
    expect(screen.getByLabelText("What is it?")).toHaveAttribute("aria-invalid", "true");
  });

  it("cancels with the button and with Escape", async () => {
    const { user, onCancel } = setup();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    await user.click(screen.getByLabelText("What is it?"));
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it("puts focus on the title when it opens", () => {
    setup();
    expect(screen.getByLabelText("What is it?")).toHaveFocus();
  });
});
