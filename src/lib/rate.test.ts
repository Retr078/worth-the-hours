import { describe, expect, it } from "vitest";
import {
  DEFAULT_HOURS_PER_DAY,
  DEFAULT_WEEKDAYS_PER_MONTH,
  hourlyRateFromMonthly,
} from "./rate";

const monthly = (amountMinor: number) => ({
  amountMinor,
  currency: "USD" as const,
});

describe("rate defaults", () => {
  it("assumes 8 hours a day and 260/12 weekdays a month", () => {
    expect(DEFAULT_HOURS_PER_DAY).toBe(8);
    expect(DEFAULT_WEEKDAYS_PER_MONTH).toBeCloseTo(21.6667, 4);
  });
});

describe("hourlyRateFromMonthly", () => {
  it("derives the hourly rate from monthly income using weekdays only", () => {
    // $5,200/month over 173.33 working hours = $30/hour
    const result = hourlyRateFromMonthly(monthly(520000));
    expect(result).toEqual({
      ok: true,
      value: { amountMinor: 3000, currency: "USD" },
    });
  });

  it("honours a custom hours-per-day", () => {
    // 6h * 21.667 = 130 working hours; $5,200 / 130 = $40
    const result = hourlyRateFromMonthly(monthly(520000), { hoursPerDay: 6 });
    expect(result).toEqual({
      ok: true,
      value: { amountMinor: 4000, currency: "USD" },
    });
  });

  it("honours a custom weekdays-per-month", () => {
    // 8h * 20 = 160 working hours; $3,200 / 160 = $20
    const result = hourlyRateFromMonthly(monthly(320000), {
      weekdaysPerMonth: 20,
    });
    expect(result).toEqual({
      ok: true,
      value: { amountMinor: 2000, currency: "USD" },
    });
  });

  it("rounds to whole minor units", () => {
    // $1,000 / 173.33 hours = $5.769... -> 577 cents
    const result = hourlyRateFromMonthly(monthly(100000));
    expect(result).toEqual({
      ok: true,
      value: { amountMinor: 577, currency: "USD" },
    });
  });

  it("accepts the maximum hours per day and weekdays per month", () => {
    expect(
      hourlyRateFromMonthly(monthly(520000), { hoursPerDay: 24 }).ok,
    ).toBe(true);
    expect(
      hourlyRateFromMonthly(monthly(520000), { weekdaysPerMonth: 23 }).ok,
    ).toBe(true);
  });

  it("accepts the smallest income that rounds up to one minor unit", () => {
    expect(hourlyRateFromMonthly(monthly(87)).ok).toBe(true);
    expect(hourlyRateFromMonthly(monthly(86)).ok).toBe(false);
  });

  it("keeps the input currency", () => {
    const result = hourlyRateFromMonthly({ amountMinor: 520000, currency: "BRL" });
    expect(result.ok && result.value.currency).toBe("BRL");
  });

  it("rejects zero or negative income", () => {
    expect(hourlyRateFromMonthly(monthly(0)).ok).toBe(false);
    expect(hourlyRateFromMonthly(monthly(-100)).ok).toBe(false);
  });

  it("rejects non-integer income", () => {
    expect(hourlyRateFromMonthly(monthly(100.5)).ok).toBe(false);
  });

  it.each([0, -1, 25, Number.NaN])("rejects hoursPerDay %s", (hoursPerDay) => {
    expect(hourlyRateFromMonthly(monthly(520000), { hoursPerDay }).ok).toBe(false);
  });

  it.each([0, -1, 24, Number.NaN])(
    "rejects weekdaysPerMonth %s",
    (weekdaysPerMonth) => {
      expect(
        hourlyRateFromMonthly(monthly(520000), { weekdaysPerMonth }).ok,
      ).toBe(false);
    },
  );

  it("rejects income so low the hourly rate rounds to zero", () => {
    expect(hourlyRateFromMonthly(monthly(1)).ok).toBe(false);
  });
});
