import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Settings } from "@/lib/types";
import { SubscriptionDrain } from "./SubscriptionDrain";

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
  bills: [
    { id: "v", name: "Video", amountMinor: 2000, currency: "USD", subscription: true },
    { id: "c", name: "Cloud", amountMinor: 48_000, currency: "USD", period: "annual", subscription: true },
  ],
};
const withPay: Settings = {
  ...settings,
  pay: {
    USD: {
      grossMode: "annual",
      grossMinor: 5_200_000,
      paidHoursPerWeek: 40,
      taxPercent: 20,
      workCostsMinor: 0,
      commuteHoursPerWeek: 0,
      prepHoursPerWeek: 0,
      paidWeeksOff: 0,
      unpaidWeeksOff: 0,
    },
  },
};

describe("SubscriptionDrain", () => {
  it("is hidden without subscriptions", () => {
    const { container } = render(<SubscriptionDrain settings={{ ...settings, bills: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows each subscription by drain, with the total and its share", () => {
    render(<SubscriptionDrain settings={withPay} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Cloud3 workdays a year$480.00 a year");
    expect(rows[1]).toHaveTextContent("Video1.5 workdays a year$240.00 a year");
    expect(screen.getByRole("region", { name: "Subscription drain (USD)" })).toHaveTextContent(
      "Together: 4.5 workdays a year ($720.00), 1.7% of your working year.",
    );
  });

  it("never calls a real cost 0.0% of the year", () => {
    const tiny = { id: "t", name: "Tiny", amountMinor: 100, currency: "USD", subscription: true } as const;
    render(<SubscriptionDrain settings={{ ...withPay, bills: [tiny] }} />);
    expect(screen.getByRole("region")).toHaveTextContent("less than 0.1% of your working year.");
  });

  it("says pay details are needed for workdays", () => {
    render(<SubscriptionDrain settings={settings} />);
    const region = screen.getByRole("region", { name: "Subscription drain (USD)" });
    expect(region).toHaveTextContent("Add your pay details above");
    expect(within(region).queryByText(/workdays a year/)).not.toBeInTheDocument();
    expect(region).toHaveTextContent("Together: $720.00 a year.");
  });
});
