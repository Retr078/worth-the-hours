import { describe, expect, it } from "vitest";
import {
  availableBases,
  effectiveRate,
  otherRate,
  rateBasis,
  upsertBill,
  withBasis,
  withPay,
  withoutPay,
} from "./bills";
import { settingsSchema } from "./schemas";
import type { PayDetails, Settings } from "./types";

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
};
const rent = { id: "b1", name: "Rent", amountMinor: 150_000, currency: "USD" } as const;
const withRent: Settings = { ...settings, bills: [rent] };
const pay: PayDetails = {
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

const must = (result: ReturnType<typeof withPay>): Settings => {
  if (!result.ok) throw new Error(result.error);
  return result.value;
};
const rateOf = (s: Settings) => effectiveRate(s, "USD");

describe("rate basis", () => {
  it("defaults to standard, or disposable once there are bills", () => {
    expect(rateBasis(settings, "USD")).toBe("standard");
    expect(rateBasis(withRent, "USD")).toBe("disposable");
  });

  it("offers only the bases there is data for", () => {
    expect(availableBases(settings, "USD")).toEqual(["standard"]);
    expect(availableBases({ ...withRent, pay: { USD: pay } }, "USD")).toEqual([
      "standard",
      "net",
      "disposable",
    ]);
  });

  it("measures with the chosen basis", () => {
    const full = must(withPay(withRent, "USD", pay));
    // (39,520 − 12 × 1,500) over 2,480 hours.
    expect(rateOf(full)).toEqual({ ok: true, value: 868 });
    expect(rateOf(must(withBasis(full, "USD", "net")))).toEqual({ ok: true, value: 1594 });
    expect(rateOf(must(withBasis(full, "USD", "standard")))).toEqual({ ok: true, value: 2000 });
  });

  it("keeps saving pay details from changing a rate that does not use them", () => {
    expect(rateOf(must(withPay(settings, "USD", pay)))).toEqual({ ok: true, value: 2000 });
  });

  it("falls back when the data behind the chosen basis is removed", () => {
    const net = must(withBasis(must(withPay(settings, "USD", pay)), "USD", "net"));
    const removed = must(withoutPay(net, "USD"));
    expect(rateBasis(removed, "USD")).toBe("standard");
    expect(removed.pay?.USD).toBeUndefined();
    expect(removed.basis?.USD).toBeUndefined();
  });

  it("keeps pay details whose removal would leave no rate", () => {
    const low: Settings = {
      activeCurrency: "USD",
      rates: { USD: { hourlyRateMinor: 1000, source: { mode: "hourly" } } },
    };
    const full = must(upsertBill(must(withPay(low, "USD", pay)), { ...rent, amountMinor: 200_000 }));
    expect(withoutPay(full, "USD").ok).toBe(false);
    // Fine under a basis that does not need the bills to fit.
    expect(withoutPay(must(withBasis(full, "USD", "standard")), "USD").ok).toBe(true);
  });

  it("refuses a basis it has no data for", () => {
    expect(withBasis(settings, "USD", "net").ok).toBe(false);
  });

  it("refuses pay details or bills that would leave no disposable income", () => {
    const small = { ...pay, grossMinor: 2_000_000, workCostsMinor: 0 };
    expect(withPay(withRent, "USD", small).ok).toBe(false);
    const full = must(withPay(withRent, "USD", pay));
    expect(upsertBill(full, { ...rent, amountMinor: 330_000 }).ok).toBe(false);
  });

  it("needs a standard rate before pay details", () => {
    expect(withPay({ activeCurrency: "USD", rates: {} }, "USD", pay).ok).toBe(false);
  });

  it("gives the second figure to show beside the first", () => {
    expect(otherRate(settings, "USD")).toBeNull();
    expect(otherRate(withRent, "USD")).toMatchObject({ basis: "standard", rateMinor: 2000 });
    const full = must(withPay(withRent, "USD", pay));
    expect(otherRate(full, "USD")).toMatchObject({ basis: "net", rateMinor: 1594 });
    expect(otherRate(must(withBasis(full, "USD", "net")), "USD")).toMatchObject({
      basis: "disposable",
      rateMinor: 868,
    });
  });

  it("is kept by the settings schema", () => {
    const full = must(withBasis(must(withPay(settings, "USD", pay)), "USD", "net"));
    expect(settingsSchema.parse(full)).toEqual(full);
  });
});
