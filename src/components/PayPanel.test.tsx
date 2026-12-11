import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/result";
import type { PayDetails, Settings } from "@/lib/types";
import { PayPanel } from "./PayPanel";

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
};
const details: PayDetails = {
  grossMode: "annual",
  grossMinor: 5_200_000,
  paidHoursPerWeek: 40,
  taxPercent: 20,
  workCostsMinor: 208_000,
  commuteHoursPerWeek: 5,
  prepHoursPerWeek: 3,
  paidWeeksOff: 2,
  unpaidWeeksOff: 0,
};

function setup(value: Settings = settings, onSave = vi.fn(() => ok(value))) {
  const onRemove = vi.fn(() => ok(settings));
  render(<PayPanel settings={value} onSave={onSave} onRemove={onRemove} />);
  return { user: userEvent.setup(), onSave, onRemove };
}

const fill = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText("Gross pay (USD)"), "52000");
  await user.type(screen.getByLabelText("Paid hours per week"), "40");
  await user.type(screen.getByLabelText("Tax (% of gross pay)"), "20");
  await user.type(screen.getByLabelText("Work costs per year (USD)"), "2080");
  await user.type(screen.getByLabelText("Commute hours per week"), "5");
  await user.type(screen.getByLabelText("Unpaid prep hours per week"), "3");
  await user.type(screen.getByLabelText("Paid weeks off per year"), "2");
};

describe("PayPanel", () => {
  it("saves what was typed", async () => {
    const { user, onSave } = setup();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Save pay details" }));
    expect(onSave).toHaveBeenCalledWith(details);
    expect(screen.getByText("Pay details saved.")).toBeInTheDocument();
  });

  it("marks the field at fault and saves nothing", async () => {
    const { user, onSave } = setup();
    await user.click(screen.getByRole("button", { name: "Save pay details" }));
    expect(screen.getByLabelText("Gross pay (USD)")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Gross pay");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows why saving was refused", async () => {
    const { user } = setup(settings, vi.fn(() => fail("Nothing was changed.")));
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Save pay details" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing was changed.");
  });

  it("compares gross with true net, factor by factor", () => {
    setup({ ...settings, pay: { USD: details } });
    const result = screen.getByRole("group", { name: "Gross against true net" });
    expect(result).toHaveTextContent("Gross$25.00 an hour");
    expect(result).toHaveTextContent("True net$15.94 an hour");
    expect(result).toHaveTextContent("Tax−$5.00");
    expect(result).toHaveTextContent("Work costs−$1.00");
    expect(result).toHaveTextContent("Commute−$2.04");
    expect(result).toHaveTextContent("Unpaid prep−$1.02");
  });

  it("shows why removing was refused, and keeps the form", async () => {
    const onRemove = () => fail("Nothing was changed.");
    render(<PayPanel settings={{ ...settings, pay: { USD: details } }} onSave={vi.fn()} onRemove={onRemove} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove pay details" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirm removing pay details" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing was changed.");
    expect(screen.getByLabelText("Gross pay (USD)")).toHaveValue("52000.00");
  });

  it("removes pay details only on a second press", async () => {
    const { user, onRemove } = setup({ ...settings, pay: { USD: details } });
    await user.click(screen.getByRole("button", { name: "Remove pay details" }));
    expect(onRemove).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm removing pay details" }));
    expect(onRemove).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Gross pay (USD)")).toHaveValue("");
  });
});
