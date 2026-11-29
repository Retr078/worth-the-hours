import { lastDaysRange, monthRange, yearRange, type DateRange } from "./analytics";
import {
  addDays,
  browserTimeZone,
  dayPartsOf,
  daysBetween,
  parseDayKey,
  startOfDay,
} from "./calendar";
import { fail, ok, type Result } from "./result";
import type { Decision } from "./types";

/** A time window the Analytics page can filter by. `month` is 0-based, like `Date`. */
export type Period =
  | { kind: "last"; days: 7 | 30 }
  | { kind: "month"; year: number; month: number }
  | { kind: "year"; year: number }
  | { kind: "all" }
  /** `from` and `to` are "YYYY-MM-DD" (the value of a date input), both inclusive. */
  | { kind: "custom"; from: string; to: string };

/** Longer ranges are grouped by month so a chart stays readable. */
const MAX_DAILY_BUCKET_DAYS = 62;

/**
 * Turns a period into a half-open range (start inclusive, end exclusive).
 * Days begin and end at midnight in `timeZone`.
 */
export function periodRange(
  period: Period,
  now: Date,
  decisions: readonly Decision[],
  timeZone: string = browserTimeZone(),
): Result<DateRange> {
  switch (period.kind) {
    case "last":
      return ok(lastDaysRange(now, period.days, timeZone));
    case "month":
      return ok(monthRange(period.year, period.month, timeZone));
    case "year":
      return ok(yearRange(period.year, timeZone));
    case "all": {
      const times = decisions.map((d) => new Date(d.createdAt).getTime());
      const earliest = new Date(times.length > 0 ? Math.min(...times) : now.getTime());
      const latest = new Date(Math.max(now.getTime(), ...times));
      return ok({
        start: startOfDay(dayPartsOf(earliest, timeZone), timeZone),
        end: startOfDay(addDays(dayPartsOf(latest, timeZone), 1), timeZone),
      });
    }
    case "custom": {
      if (!period.from.trim() || !period.to.trim()) {
        return fail("Choose both a start and an end date.");
      }
      const from = parseDayKey(period.from);
      const to = parseDayKey(period.to);
      if (!from || !to) return fail("Enter valid dates.");
      if (daysBetween(from, to) < 0) {
        return fail("The start date must be on or before the end date.");
      }
      return ok({
        start: startOfDay(from, timeZone),
        end: startOfDay(addDays(to, 1), timeZone),
      });
    }
  }
}

export interface MonthKey {
  year: number;
  month: number;
}

/** Months that have at least one decision, newest first. */
export function monthsWithData(
  decisions: readonly Decision[],
  timeZone: string = browserTimeZone(),
): MonthKey[] {
  const seen = new Map<string, MonthKey>();
  for (const decision of decisions) {
    const { year, month } = dayPartsOf(new Date(decision.createdAt), timeZone);
    seen.set(`${year}-${month}`, { year, month });
  }
  return [...seen.values()].sort((a, b) => b.year - a.year || b.month - a.month);
}

/** Years that have at least one decision, newest first. */
export function yearsWithData(
  decisions: readonly Decision[],
  timeZone: string = browserTimeZone(),
): number[] {
  return [
    ...new Set(decisions.map((d) => dayPartsOf(new Date(d.createdAt), timeZone).year)),
  ].sort((a, b) => b - a);
}

export type Granularity = "day" | "month";

/**
 * Daily buckets for up to 62 calendar days, monthly beyond that. The days are
 * counted on the calendar, so a daylight-saving change cannot tip the result.
 */
export function bucketGranularity(
  range: DateRange,
  timeZone: string = browserTimeZone(),
): Granularity {
  const days = daysBetween(dayPartsOf(range.start, timeZone), dayPartsOf(range.end, timeZone));
  return days <= MAX_DAILY_BUCKET_DAYS ? "day" : "month";
}
