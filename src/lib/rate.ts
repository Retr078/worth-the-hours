import { fail, ok, type Result } from "./result";
import type { Money } from "./types";

export const DEFAULT_HOURS_PER_DAY = 8;
/** 52 weeks * 5 weekdays / 12 months. Weekends are excluded. */
export const DEFAULT_WEEKDAYS_PER_MONTH = 260 / 12;

export interface WorkSchedule {
  hoursPerDay?: number;
  weekdaysPerMonth?: number;
}

/**
 * Derives an hourly rate (in minor units) from monthly income, weekends excluded.
 * The result is rounded to a whole minor unit, so it can differ from the exact
 * value by up to half a minor unit (a larger relative error for low rates or
 * zero-decimal currencies such as JPY).
 */
export function hourlyRateFromMonthly(
  monthlyIncome: Money,
  {
    hoursPerDay = DEFAULT_HOURS_PER_DAY,
    weekdaysPerMonth = DEFAULT_WEEKDAYS_PER_MONTH,
  }: WorkSchedule = {},
): Result<Money> {
  if (!Number.isSafeInteger(monthlyIncome.amountMinor) || monthlyIncome.amountMinor <= 0) {
    return fail("Enter a valid monthly income greater than zero.");
  }
  if (!Number.isFinite(hoursPerDay) || hoursPerDay <= 0 || hoursPerDay > 24) {
    return fail("Hours per day must be between 0 and 24.");
  }
  if (
    !Number.isFinite(weekdaysPerMonth) ||
    weekdaysPerMonth <= 0 ||
    weekdaysPerMonth > 23
  ) {
    return fail("Working days per month must be between 0 and 23.");
  }

  const hourly = Math.round(
    monthlyIncome.amountMinor / (hoursPerDay * weekdaysPerMonth),
  );
  if (hourly < 1) return fail("Income is too low to calculate an hourly rate.");

  return ok({ amountMinor: hourly, currency: monthlyIncome.currency });
}
