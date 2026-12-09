import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/lib/result";
import type { Settings } from "@/lib/types";
import { GoalPanel } from "./GoalPanel";

const settings: Settings = { activeCurrency: "USD", rates: {} };
const withTrip: Settings = {
  ...settings,
  goals: { USD: { name: "Trip", targetMinor: 50000, since: "2026-06-10T12:00:00.000Z" } },
};

function setup(current = settings) {
  const onSave = vi.fn((): Result<Settings> => ok(current));
  const onRemove = vi.fn((): Result<Settings> => ok(settings));
  render(<GoalPanel settings={current} onSave={onSave} onRemove={onRemove} />);
  return { user: userEvent.setup(), onSave, onRemove };
}

describe("GoalPanel", () => {
  it("sends the name and amount, and confirms", async () => {
    const { user, onSave } = setup();
    await user.type(screen.getByLabelText("Goal name"), "Trip");
    await user.type(screen.getByLabelText("Target amount (USD)"), "500");
    await user.click(screen.getByRole("button", { name: "Set goal" }));
    expect(onSave).toHaveBeenCalledWith("Trip", "500");
    expect(screen.getByRole("status")).toHaveTextContent("Goal saved.");
  });

  it("shows why a goal was refused", async () => {
    const { user, onSave } = setup();
    onSave.mockReturnValue(fail("Enter a name for the goal."));
    await user.click(screen.getByRole("button", { name: "Set goal" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a name for the goal.");
  });

  it("fills in the current goal, and removes it only after a second press", async () => {
    const { user, onRemove } = setup(withTrip);
    expect(screen.getByLabelText("Goal name")).toHaveValue("Trip");
    expect(screen.getByLabelText("Target amount (USD)")).toHaveValue("500.00");
    await user.click(screen.getByRole("button", { name: "Remove goal" }));
    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Press again");
    await user.click(screen.getByRole("button", { name: "Confirm removing goal" }));
    expect(onRemove).toHaveBeenCalled();
    expect(screen.getByLabelText("Goal name")).toHaveValue("");
  });
});
