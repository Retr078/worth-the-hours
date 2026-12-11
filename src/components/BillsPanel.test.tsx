import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ok } from "@/lib/result";
import type { Settings } from "@/lib/types";
import { BillsPanel } from "./BillsPanel";

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
  bills: [{ id: "b1", name: "Rent", amountMinor: 50000, currency: "USD" }],
};

function setup(unadjusted = 0) {
  const props = {
    onSave: vi.fn(() => ok(settings)),
    onRemove: vi.fn(() => ok(settings)),
    onResolve: vi.fn(() => ok(0)),
  };
  render(<BillsPanel settings={settings} unadjusted={unadjusted} {...props} />);
  return { user: userEvent.setup(), ...props };
}

describe("BillsPanel", () => {
  it("lists bills and the rate after them", () => {
    setup();
    expect(screen.getByText("Rent")).toBeInTheDocument();
    expect(screen.getByText(/\$17\.12 per hour/)).toBeInTheDocument();
  });

  it("does not offer to recalculate earlier decisions once there are pay details", () => {
    const pay = {
      grossMode: "annual",
      grossMinor: 5_200_000,
      paidHoursPerWeek: 40,
      taxPercent: 20,
      workCostsMinor: 0,
      commuteHoursPerWeek: 0,
      prepHoursPerWeek: 0,
      paidWeeksOff: 0,
      unpaidWeeksOff: 0,
    } as const;
    render(
      <BillsPanel
        settings={{ ...settings, pay: { USD: pay } }}
        unadjusted={2}
        onSave={vi.fn()}
        onRemove={vi.fn()}
        onResolve={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: /Recalculate/ })).not.toBeInTheDocument();
  });

  it("adds a bill", async () => {
    const { user, onSave } = setup();
    await user.type(screen.getByLabelText("Bill name"), "Power");
    await user.type(screen.getByLabelText("Monthly amount (USD)"), "80");
    await user.click(screen.getByRole("button", { name: "Add bill" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Power", amountMinor: 8000, currency: "USD" }),
    );
  });

  it("adds a yearly subscription", async () => {
    const { user, onSave } = setup();
    await user.type(screen.getByLabelText("Bill name"), "Cloud");
    await user.selectOptions(screen.getByLabelText("How often"), "annual");
    await user.type(screen.getByLabelText("Yearly amount (USD)"), "480");
    await user.click(screen.getByRole("checkbox", { name: "This is a subscription" }));
    await user.click(screen.getByRole("button", { name: "Add bill" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ amountMinor: 48_000, period: "annual", subscription: true }),
    );
    expect(screen.getByLabelText("How often")).toHaveValue("monthly");
    expect(screen.getByRole("checkbox", { name: "This is a subscription" })).not.toBeChecked();
  });

  it("keeps a yearly bill yearly when it is edited", async () => {
    const onSave = vi.fn(() => ok(settings));
    const cloud = {
      id: "c",
      name: "Cloud",
      amountMinor: 48_000,
      currency: "USD",
      period: "annual",
      subscription: true,
    } as const;
    render(
      <BillsPanel
        settings={{ ...settings, bills: [cloud] }}
        unadjusted={0}
        onSave={onSave}
        onRemove={vi.fn()}
        onResolve={vi.fn()}
      />,
    );
    expect(screen.getByRole("listitem")).toHaveTextContent("$480.00 a year");
    await userEvent.click(screen.getByRole("button", { name: "Edit Cloud" }));
    await userEvent.click(screen.getByRole("button", { name: "Save bill" }));
    expect(onSave).toHaveBeenCalledWith(cloud);
  });

  it("edits a bill in place", async () => {
    const { user, onSave } = setup();
    await user.click(screen.getByRole("button", { name: "Edit Rent" }));
    await user.clear(screen.getByLabelText("Monthly amount (USD)"));
    await user.type(screen.getByLabelText("Monthly amount (USD)"), "600");
    await user.click(screen.getByRole("button", { name: "Save bill" }));
    expect(onSave).toHaveBeenCalledWith({ id: "b1", name: "Rent", amountMinor: 60000, currency: "USD" });
  });

  it("removes a bill", async () => {
    const { user, onRemove } = setup();
    await user.click(screen.getByRole("button", { name: "Remove Rent" }));
    expect(onRemove).toHaveBeenCalledWith("b1");
  });

  it("asks about earlier decisions only when there are some", async () => {
    const { user, onResolve } = setup(2);
    await user.click(screen.getByRole("button", { name: "Recalculate 2 decisions" }));
    expect(onResolve).toHaveBeenCalledWith(true);
    await user.click(screen.getByRole("button", { name: "Keep as they are" }));
    expect(onResolve).toHaveBeenCalledWith(false);
  });

  it("does not ask otherwise", () => {
    setup(0);
    expect(screen.queryByRole("button", { name: /Recalculate/ })).toBeNull();
  });
});
