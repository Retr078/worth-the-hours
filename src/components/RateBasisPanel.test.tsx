import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/result";
import type { Settings } from "@/lib/types";
import { RateBasisPanel } from "./RateBasisPanel";

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
};
const withRent: Settings = {
  ...settings,
  bills: [{ id: "b1", name: "Rent", amountMinor: 50000, currency: "USD" }],
};

describe("RateBasisPanel", () => {
  it("is hidden while there is nothing to choose between", () => {
    const { container } = render(<RateBasisPanel settings={settings} onChoose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows each rate and saves the choice", async () => {
    const onChoose = vi.fn(() => ok(withRent));
    render(<RateBasisPanel settings={withRent} onChoose={onChoose} />);
    expect(screen.getByRole("radio", { name: /Disposable.*\$17\.12/ })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: /Standard.*\$20\.00/ }));
    expect(onChoose).toHaveBeenCalledWith("standard");
  });

  it("shows why a choice was refused", async () => {
    render(<RateBasisPanel settings={withRent} onChoose={() => fail("No room left.")} />);
    await userEvent.click(screen.getByRole("radio", { name: /Standard/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("No room left.");
  });

  it("is reachable by its heading", () => {
    render(<RateBasisPanel settings={withRent} onChoose={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Rate used for purchases (USD)" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Rate used for purchases (USD)" })).toBeInTheDocument();
  });

  it("warns about disposable income even while another basis is used", () => {
    const broke: Settings = {
      ...withRent,
      bills: [{ ...withRent.bills![0], amountMinor: 900000 }],
      basis: { USD: "standard" },
    };
    render(<RateBasisPanel settings={broke} onChoose={vi.fn()} />);
    expect(screen.getByText(/bills would take all of your pay/)).toBeInTheDocument();
  });

  it("warns when bills take all the pay", () => {
    const broke: Settings = { ...withRent, bills: [{ ...withRent.bills![0], amountMinor: 900000 }] };
    render(<RateBasisPanel settings={broke} onChoose={vi.fn()} />);
    expect(screen.getByRole("radio", { name: /Disposable.*unavailable/ })).toBeInTheDocument();
    expect(screen.getByText(/bills would take all of your pay/)).toBeInTheDocument();
  });
});
