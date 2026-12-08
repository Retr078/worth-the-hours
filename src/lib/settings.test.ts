import { effectiveRate } from "./bills";
import { describe, expect, it } from "vitest";
import {
  applyRate,
  buildProfile,
  buildRateConfig,
  invalidRateField,
  profileFormValues,
  rateFormValues,
  timeZoneFor,
  withActiveCurrency,
  withProfile,
  type RateFormValues,
  invalidProfileField,
} from "./settings";
import { browserTimeZone } from "./calendar";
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

describe("profile", () => {
  it("accepts a name and a real time zone, trimming the name", () => {
    expect(buildProfile({ name: "  Sam ", timeZone: "America/New_York" })).toEqual({
      ok: true,
      value: { name: "Sam", timeZone: "America/New_York" },
    });
  });

  it("rejects a blank name, a very long name and an unknown zone", () => {
    expect(buildProfile({ name: "   ", timeZone: "UTC" }).ok).toBe(false);
    expect(buildProfile({ name: "x".repeat(61), timeZone: "UTC" }).ok).toBe(false);
    const bad = buildProfile({ name: "Sam", timeZone: "Mars/Olympus" });
    expect(bad).toEqual({ ok: false, error: "Choose a valid time zone." });
  });

  it("keeps the rates and the active currency when the profile is set", () => {
    const base: Settings = {
      activeCurrency: "EUR",
      rates: { EUR: { hourlyRateMinor: 1500, source: { mode: "hourly" } } },
    };
    const next = withProfile(base, { name: "Sam", timeZone: "UTC" });
    expect(next).toEqual({ ...base, profile: { name: "Sam", timeZone: "UTC" } });
    expect(base).not.toHaveProperty("profile");
  });

  it("keeps the profile when a rate or the active currency changes", () => {
    const base: Settings = {
      activeCurrency: "USD",
      rates: {},
      profile: { name: "Sam", timeZone: "UTC" },
    };
    const rate = { hourlyRateMinor: 2000, source: { mode: "hourly" as const } };
    expect(applyRate(base, "USD", rate).profile).toEqual(base.profile);
    expect(withActiveCurrency(base, "EUR").profile).toEqual(base.profile);
  });

  it("starts the form from the saved profile, or from this browser's zone", () => {
    expect(profileFormValues(null)).toEqual({ name: "", timeZone: browserTimeZone(), workType: "" });
    expect(
      profileFormValues({ activeCurrency: "USD", rates: {}, profile: { name: "Sam", timeZone: "UTC" } }),
    ).toEqual({ name: "Sam", timeZone: "UTC", workType: "full" });
  });

  it("uses the saved zone for dates, falling back to the browser's", () => {
    expect(timeZoneFor(null)).toBe(browserTimeZone());
    expect(
      timeZoneFor({ activeCurrency: "USD", rates: {}, profile: { name: "Sam", timeZone: "Asia/Tokyo" } }),
    ).toBe("Asia/Tokyo");
  });
});

describe("invalidRateField", () => {
  const values = (patch: Partial<RateFormValues>): RateFormValues => ({
    currency: "USD",
    mode: "monthly",
    amountText: "4000",
    hoursPerDayText: "8",
    weekdaysPerMonthText: "21.67",
    ...patch,
  });

  it("is null when everything is valid", () => {
    expect(invalidRateField(values({}))).toBeNull();
    expect(invalidRateField(values({ mode: "hourly", amountText: "20" }))).toBeNull();
  });

  it("points at the amount when it cannot be read", () => {
    expect(invalidRateField(values({ amountText: "abc" }))).toBe("amount");
    expect(invalidRateField(values({ mode: "hourly", amountText: "" }))).toBe("amount");
  });

  it("points at hours per day, not the other inputs", () => {
    expect(invalidRateField(values({ hoursPerDayText: "x" }))).toBe("hours");
    expect(invalidRateField(values({ hoursPerDayText: "25" }))).toBe("hours");
    expect(invalidRateField(values({ hoursPerDayText: "0" }))).toBe("hours");
  });

  it("points at working days per month", () => {
    expect(invalidRateField(values({ weekdaysPerMonthText: "" }))).toBe("days");
    expect(invalidRateField(values({ weekdaysPerMonthText: "24" }))).toBe("days");
  });

  it("ignores the schedule fields when paid by the hour", () => {
    expect(
      invalidRateField(values({ mode: "hourly", amountText: "20", hoursPerDayText: "x" })),
    ).toBeNull();
  });
});

describe("full time and part time", () => {
  const part = {
    currency: "USD",
    mode: "hourly",
    amountText: "20",
    hoursPerDayText: "4",
    weekdaysPerMonthText: "20",
    partTime: true,
  } as const;

  it("asks for the choice when it is left blank", () => {
    const values = { name: "Sam", timeZone: "UTC", workType: "" } as const;
    expect(buildProfile(values)).toEqual({ ok: false, error: "Choose full time or part time." });
    expect(invalidProfileField(values)).toBe("workType");
  });

  it("keeps a part-time schedule with an hourly rate and reads it back", () => {
    const built = buildRateConfig(part);
    expect(built.ok && built.value.source).toEqual({ mode: "hourly", hoursPerDay: 4, weekdaysPerMonth: 20 });
    if (!built.ok) return;
    const saved = applyRate(null, "USD", built.value);
    expect(rateFormValues(saved, "USD")).toMatchObject({ hoursPerDayText: "4", weekdaysPerMonthText: "20" });
  });

  it("requires the hours of a part-time worker", () => {
    const blank = { ...part, hoursPerDayText: "" };
    expect(buildRateConfig(blank).ok).toBe(false);
    expect(invalidRateField(blank)).toBe("hours");
  });

  it("spreads bills over the part-time hours", () => {
    const built = buildRateConfig(part);
    if (!built.ok) throw new Error(built.error);
    const settings = {
      ...applyRate(null, "USD", built.value),
      bills: [{ id: "b", name: "Rent", amountMinor: 80000, currency: "USD" as const }],
    };
    // 80 hours a month, so $800 of bills is $10 an hour.
    expect(effectiveRate(settings, "USD")).toEqual({ ok: true, value: 1000 });
  });
});
