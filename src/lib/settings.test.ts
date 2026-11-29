import { describe, expect, it } from "vitest";
import {
  applyRate,
  buildRateConfig,
  rateFormValues,
  withActiveCurrency,
} from "./settings";
import type { Settings } from "./types";

describe("buildRateConfig", () => {
  it("builds an hourly rate config from text", () => {
    const result = buildRateConfig({
      currency: "USD",
      mode: "hourly",
      amountText: "25.50",
      hoursPerDayText: "8",
      weekdaysPerMonthText: "21.67",
    });
    expect(result).toEqual({
      ok: true,
      value: { hourlyRateMinor: 2550, source: { mode: "hourly" } },
    });
  });

  it("derives the hourly rate from monthly income", () => {
    const result = buildRateConfig({
      currency: "USD",
      mode: "monthly",
      amountText: "3500",
      hoursPerDayText: "8",
      weekdaysPerMonthText: "21",
    });
    expect(result).toEqual({
      ok: true,
      value: {
        hourlyRateMinor: 2083, // 350000 / (8 * 21) = 2083.33
        source: {
          mode: "monthly",
          monthlyIncomeMinor: 350000,
          hoursPerDay: 8,
          weekdaysPerMonth: 21,
        },
      },
    });
  });

  it("rejects an invalid or zero amount", () => {
    const base = {
      currency: "USD" as const,
      mode: "hourly" as const,
      hoursPerDayText: "8",
      weekdaysPerMonthText: "21.67",
    };
    expect(buildRateConfig({ ...base, amountText: "" }).ok).toBe(false);
    expect(buildRateConfig({ ...base, amountText: "abc" }).ok).toBe(false);
    expect(buildRateConfig({ ...base, amountText: "0" }).ok).toBe(false);
  });

  it("rejects bad schedule values in monthly mode", () => {
    const base = {
      currency: "USD" as const,
      mode: "monthly" as const,
      amountText: "3500",
    };
    expect(
      buildRateConfig({ ...base, hoursPerDayText: "0", weekdaysPerMonthText: "21" }).ok,
    ).toBe(false);
    expect(
      buildRateConfig({ ...base, hoursPerDayText: "25", weekdaysPerMonthText: "21" }).ok,
    ).toBe(false);
    expect(
      buildRateConfig({ ...base, hoursPerDayText: "8", weekdaysPerMonthText: "abc" }).ok,
    ).toBe(false);
    expect(
      buildRateConfig({ ...base, hoursPerDayText: "8", weekdaysPerMonthText: "30" }).ok,
    ).toBe(false);
  });

  it("ignores the schedule fields in hourly mode", () => {
    const result = buildRateConfig({
      currency: "JPY",
      mode: "hourly",
      amountText: "1500",
      hoursPerDayText: "",
      weekdaysPerMonthText: "",
    });
    expect(result.ok && result.value.hourlyRateMinor).toBe(1500);
  });
});

describe("applyRate", () => {
  const rate = { hourlyRateMinor: 2000, source: { mode: "hourly" as const } };

  it("creates settings when none exist", () => {
    expect(applyRate(null, "USD", rate)).toEqual({
      activeCurrency: "USD",
      rates: { USD: rate },
    });
  });

  it("keeps other currencies' rates and switches the active currency", () => {
    const prev: Settings = {
      activeCurrency: "USD",
      rates: { USD: rate },
    };
    const eur = { hourlyRateMinor: 1800, source: { mode: "hourly" as const } };
    const next = applyRate(prev, "EUR", eur);
    expect(next).toEqual({
      activeCurrency: "EUR",
      rates: { USD: rate, EUR: eur },
    });
  });

  it("does not mutate the previous settings", () => {
    const prev: Settings = { activeCurrency: "USD", rates: { USD: rate } };
    const snapshot = JSON.stringify(prev);
    applyRate(prev, "EUR", rate);
    expect(JSON.stringify(prev)).toBe(snapshot);
  });
});

describe("withActiveCurrency", () => {
  const rate = { hourlyRateMinor: 2000, source: { mode: "hourly" as const } };

  it("creates settings with no rates when none exist yet", () => {
    expect(withActiveCurrency(null, "EUR")).toEqual({
      activeCurrency: "EUR",
      rates: {},
    });
  });

  it("switches the active currency and keeps every saved rate", () => {
    const prev: Settings = { activeCurrency: "USD", rates: { USD: rate } };
    expect(withActiveCurrency(prev, "EUR")).toEqual({
      activeCurrency: "EUR",
      rates: { USD: rate },
    });
  });

  it("does not mutate the previous settings", () => {
    const prev: Settings = { activeCurrency: "USD", rates: { USD: rate } };
    const snapshot = JSON.stringify(prev);
    withActiveCurrency(prev, "EUR");
    expect(JSON.stringify(prev)).toBe(snapshot);
  });
});

describe("rateFormValues", () => {
  it("returns defaults for a currency with no saved rate", () => {
    expect(rateFormValues(null, "USD")).toEqual({
      currency: "USD",
      mode: "hourly",
      amountText: "",
      hoursPerDayText: "8",
      weekdaysPerMonthText: "21.67",
    });
  });

  it("prefills an hourly rate", () => {
    const settings: Settings = {
      activeCurrency: "USD",
      rates: { USD: { hourlyRateMinor: 2550, source: { mode: "hourly" } } },
    };
    const values = rateFormValues(settings, "USD");
    expect(values.mode).toBe("hourly");
    expect(values.amountText).toBe("25.50");
  });

  it("prefills monthly income and the schedule", () => {
    const settings: Settings = {
      activeCurrency: "USD",
      rates: {
        USD: {
          hourlyRateMinor: 2083,
          source: {
            mode: "monthly",
            monthlyIncomeMinor: 350000,
            hoursPerDay: 7,
            weekdaysPerMonth: 20,
          },
        },
      },
    };
    expect(rateFormValues(settings, "USD")).toEqual({
      currency: "USD",
      mode: "monthly",
      amountText: "3500.00",
      hoursPerDayText: "7",
      weekdaysPerMonthText: "20",
    });
  });
});
