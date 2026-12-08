import { describe, expect, it } from "vitest";
import { buildBill, effectiveRate, keepRates, recalculate, removeBill, upsertBill } from "./bills";
import { buildDecision, rebuildDecision } from "./decision";
import { withProfile } from "./settings";
import type { Settings } from "./types";

// $3,000 a month over 150 hours is $20.00 an hour.
const settings: Settings = {
  activeCurrency: "USD",
  rates: {
    USD: {
      hourlyRateMinor: 2000,
      source: { mode: "monthly", monthlyIncomeMinor: 300000, hoursPerDay: 7.5, weekdaysPerMonth: 20 },
    },
  },
};
const rent = { id: "b1", name: "Rent", amountMinor: 150000, currency: "USD" } as const;
const withRent: Settings = { ...settings, bills: [rent] };
const input = { title: "Shoes", priceMinor: 10000, currency: "USD", tagId: "t", outcome: "buy" } as const;
const now = new Date("2026-06-15T12:00:00.000Z");

const decide = (s: Settings) => {
  const result = buildDecision(input, s, now, "d1");
  if (!result.ok) throw new Error(result.error);
  return result.value;
};

describe("effective rate", () => {
  it("is the pay rate without bills", () => {
    expect(effectiveRate(settings, "USD")).toEqual({ ok: true, value: 2000 });
  });

  it("subtracts monthly bills from monthly pay", () => {
    expect(effectiveRate(withRent, "USD")).toEqual({ ok: true, value: 1000 });
  });

  it("spreads bills over standard hours for an hourly rate", () => {
    const hourly: Settings = {
      activeCurrency: "USD",
      rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
      bills: [{ ...rent, amountMinor: 173333 }],
    };
    expect(effectiveRate(hourly, "USD")).toEqual({ ok: true, value: 1000 });
  });

  it("ignores bills in other currencies", () => {
    const eur = { ...settings, bills: [{ ...rent, currency: "EUR" as const }] };
    expect(effectiveRate(eur, "USD")).toEqual({ ok: true, value: 2000 });
  });

  it("fails without a rate, or when bills take all the pay", () => {
    expect(effectiveRate(null, "USD").ok).toBe(false);
    expect(effectiveRate({ ...settings, bills: [{ ...rent, amountMinor: 300000 }] }, "USD").ok).toBe(false);
  });
});

describe("editing bills", () => {
  it("validates the form", () => {
    expect(buildBill(" Rent ", "1500", "USD", "b1")).toEqual({ ok: true, value: rent });
    expect(buildBill("", "1500", "USD", "b1").ok).toBe(false);
    expect(buildBill("Rent", "nope", "USD", "b1").ok).toBe(false);
  });

  it("adds, replaces and removes", () => {
    const added = upsertBill(settings, rent);
    expect(added.ok && added.value.bills).toEqual([rent]);
    const edited = upsertBill(withRent, { ...rent, amountMinor: 1 });
    expect(edited.ok && edited.value.bills).toEqual([{ ...rent, amountMinor: 1 }]);
    expect(removeBill(withRent, "b1").bills).toEqual([]);
  });

  it("refuses a bill that leaves no pay", () => {
    expect(upsertBill(settings, { ...rent, amountMinor: 300000 }).ok).toBe(false);
  });

  it("survives a profile change", () => {
    expect(withProfile(withRent, { name: "Sam", timeZone: "UTC" }).bills).toEqual([rent]);
  });
});

describe("decisions and bills", () => {
  it("marks a decision made before any bills", () => {
    expect(decide(settings)).toMatchObject({ hourlyRateAtDecisionMinor: 2000 });
    expect(decide(settings).rateBasis).toBeUndefined();
  });

  it("uses the rate after bills, already settled", () => {
    const made = decide(withRent);
    expect(made).toMatchObject({ hourlyRateAtDecisionMinor: 1000, hoursCost: 10 });
    expect(made.rateBasis).toBe("settled");
  });

  it("stays waiting when edited", () => {
    const edited = rebuildDecision(decide(settings), { ...input, title: "Boots" }, withRent);
    expect(edited.ok && edited.value.rateBasis).toBeUndefined();
  });

  it("recalculates marked decisions once, from the rate at the time", () => {
    const [changed] = recalculate([decide(settings)], withRent, "USD");
    expect(changed).toMatchObject({ hourlyRateAtDecisionMinor: 1000, hoursCost: 10 });
    expect(changed.rateBasis).toBe("settled");
    expect(recalculate([changed], withRent, "USD")).toEqual([]);
  });

  it("can keep the old figures instead", () => {
    const [kept] = keepRates([decide(settings)], "USD");
    expect(kept.hourlyRateAtDecisionMinor).toBe(2000);
    expect(kept.rateBasis).toBe("settled");
  });

  it("leaves a decision waiting if the bills exceed its old rate", () => {
    const old = { ...decide(settings), hourlyRateAtDecisionMinor: 500 };
    expect(recalculate([old], withRent, "USD")).toEqual([]);
  });
});
