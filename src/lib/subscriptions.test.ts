import { describe, expect, it } from "vitest";
import { annualOf, buildBill, effectiveRate } from "./bills";
import { billSchema } from "./schemas";
import { formatWorkdays, subscriptionDrain } from "./subscriptions";
import type { Bill, PayDetails, Settings } from "./types";

// $41,600 net over 2,080 hours is $20.00 an hour, so $160 a workday.
const pay: PayDetails = {
  grossMode: "annual",
  grossMinor: 5_200_000,
  paidHoursPerWeek: 40,
  taxPercent: 20,
  workCostsMinor: 0,
  commuteHoursPerWeek: 0,
  prepHoursPerWeek: 0,
  paidWeeksOff: 0,
  unpaidWeeksOff: 0,
};
const rent: Bill = { id: "r", name: "Rent", amountMinor: 100_000, currency: "USD" };
const video: Bill = { id: "v", name: "Video", amountMinor: 2000, currency: "USD", subscription: true };
const cloud: Bill = {
  id: "c",
  name: "Cloud",
  amountMinor: 48_000,
  currency: "USD",
  period: "annual",
  subscription: true,
};
const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 3000, source: { mode: "hourly" } } },
  bills: [rent, video, cloud, { ...video, id: "e", currency: "EUR" }],
  pay: { USD: pay },
};

describe("yearly bills", () => {
  it("keep their period and flag", () => {
    expect(billSchema.parse(cloud)).toEqual(cloud);
    expect(buildBill("Cloud", "480", "USD", "c", { period: "annual", subscription: true })).toEqual({
      ok: true,
      value: cloud,
    });
    // Monthly and not a subscription are stored as nothing, as older bills are.
    expect(buildBill("Rent", "1000", "USD", "r", { period: "monthly", subscription: false })).toEqual({
      ok: true,
      value: rent,
    });
  });

  it("cost a twelfth each month", () => {
    expect(annualOf(cloud)).toBe(48_000);
    expect(annualOf(video)).toBe(24_000);
    // 30.00 less (1,000 + 20 + 40) a month over 173.33 hours.
    expect(effectiveRate({ ...settings, pay: undefined }, "USD")).toEqual({ ok: true, value: 2388 });
  });
});

describe("subscription drain", () => {
  it("lists subscriptions in this currency, biggest first, in workdays a year", () => {
    const drain = subscriptionDrain(settings, "USD");
    expect(drain.items).toEqual([
      { id: "c", name: "Cloud", annualMinor: 48_000, workdays: 3 },
      { id: "v", name: "Video", annualMinor: 24_000, workdays: 1.5 },
    ]);
    expect(drain.totalAnnualMinor).toBe(72_000);
    expect(drain.totalWorkdays).toBe(4.5);
    expect(drain.shareOfYear).toBeCloseTo(72_000 / 4_160_000);
  });

  it("uses the saved length of a workday", () => {
    const part: Settings = {
      ...settings,
      rates: { USD: { hourlyRateMinor: 3000, source: { mode: "hourly", hoursPerDay: 4 } } },
    };
    expect(subscriptionDrain(part, "USD").items[0].workdays).toBe(6);
  });

  it("gives costs but no workdays without pay details", () => {
    const drain = subscriptionDrain({ ...settings, pay: undefined }, "USD");
    expect(drain.items[0]).toMatchObject({ annualMinor: 48_000, workdays: null });
    expect(drain).toMatchObject({ totalWorkdays: null, shareOfYear: null });
  });

  it("is empty without subscriptions", () => {
    expect(subscriptionDrain(null, "USD").items).toEqual([]);
  });

  it("words workdays plainly", () => {
    expect(formatWorkdays(3)).toBe("3 workdays a year");
    expect(formatWorkdays(1)).toBe("1 workday a year");
    expect(formatWorkdays(1.54)).toBe("1.5 workdays a year");
    expect(formatWorkdays(0.01)).toBe("less than 0.1 workdays a year");
  });
});
