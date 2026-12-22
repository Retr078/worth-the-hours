import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { withoutGoal } from "@/lib/goal";
import { fail, ok, type Result } from "@/lib/result";
import type { Settings } from "@/lib/types";
import { GoalPanel } from "./GoalPanel";

const settings: Settings = { activeCurrency: "USD", rates: {} };
const since = "2026-06-10T12:00:00.000Z";
const withGoals: Settings = {
  ...settings,
  goals: {
    USD: {
      selectedId: "a",
      items: [
        { id: "a", name: "Trip", targetMinor: 50000, monthlyMinor: 10000, since },
        { id: "b", name: "Bike", targetMinor: 80000, since },
      ],
    },
  },
};

function setup(current = settings) {
  const props = {
    onSave: vi.fn((): Result<Settings> => ok(current)),
    onSelect: vi.fn((): Result<Settings> => ok(current)),
    onRemove: vi.fn((id: string): Result<Settings> => ok(withoutGoal(current, "USD", id))),
  };
  render(<GoalPanel settings={current} {...props} />);
  return { user: userEvent.setup(), ...props };
}

describe("GoalPanel", () => {
  it("sends a new goal and clears the form", async () => {
    const { user, onSave } = setup();
    await user.type(screen.getByLabelText("Goal name"), "Trip");
    await user.type(screen.getByLabelText("Target amount (USD)"), "500");
    await user.type(screen.getByLabelText("Saved each month (USD)"), "100");
    await user.click(screen.getByRole("button", { name: "Set goal" }));
    expect(onSave).toHaveBeenCalledWith({
      id: expect.any(String),
      name: "Trip",
      amountText: "500",
      monthlyText: "100",
    });
    expect(screen.getByRole("status")).toHaveTextContent("Goal saved.");
    expect(screen.getByLabelText("Goal name")).toHaveValue("");
  });

  it("shows why a goal was refused", async () => {
    const { user, onSave } = setup();
    onSave.mockReturnValue(fail("Enter a name for the goal."));
    await user.click(screen.getByRole("button", { name: "Set goal" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a name for the goal.");
  });

  it("lists goals and selects another", async () => {
    const { user, onSelect } = setup(withGoals);
    expect(screen.getByRole("radio", { name: /Trip/ })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: /Bike/ }));
    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("edits a goal in place", async () => {
    const { user, onSave } = setup(withGoals);
    await user.click(screen.getByRole("button", { name: "Edit Trip" }));
    expect(screen.getByLabelText("Target amount (USD)")).toHaveValue("500.00");
    expect(screen.getByLabelText("Saved each month (USD)")).toHaveValue("100.00");
    await user.click(screen.getByRole("button", { name: "Update goal" }));
    expect(onSave).toHaveBeenCalledWith({
      id: "a",
      name: "Trip",
      amountText: "500.00",
      monthlyText: "100.00",
      editing: true,
    });
    expect(screen.getByRole("button", { name: "Add goal" })).toBeInTheDocument();
  });

  it("returns focus to the form after cancelling an edit", async () => {
    const { user } = setup(withGoals);
    await user.click(screen.getByRole("button", { name: "Edit Trip" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Goal name")).toHaveFocus();
  });

  it("says where skips will count after the selected goal is removed", async () => {
    const { user } = setup(withGoals);
    await user.click(screen.getByRole("button", { name: "Remove Trip" }));
    await user.click(screen.getByRole("button", { name: "Confirm removing Trip" }));
    expect(screen.getByRole("status")).toHaveTextContent("Now saving for “Bike”.");
  });

  it("removes a goal only after a second press", async () => {
    const { user, onRemove } = setup(withGoals);
    await user.click(screen.getByRole("button", { name: "Remove Bike" }));
    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Press again");
    await user.click(screen.getByRole("button", { name: "Confirm removing Bike" }));
    expect(onRemove).toHaveBeenCalledWith("b");
  });
});
