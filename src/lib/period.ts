import { lastDaysRange, monthRange, yearRange, type DateRange } from "./analytics";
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

const DAY_MS = 24 * 60 * 60 * 1000;
/** Longer ranges are grouped by month so a chart stays readable. */
const MAX_DAILY_BUCKET_DAYS = 62;

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

const startOfNextDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);

/** Parses "YYYY-MM-DD" as a local date; rejects impossible dates like 2026-13-01. */
function parseDay(text: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  const valid =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return valid ? date : null;
}

/** Turns a period into a half-open date range (start inclusive, end exclusive). */
export function periodRange(
  period: Period,
  now: Date,
  decisions: readonly Decision[],
): Result<DateRange> {
  switch (period.kind) {
    case "last":
      return ok(lastDaysRange(now, period.days));
    case "month":
      return ok(monthRange(period.year, period.month));
    case "year":
      return ok(yearRange(period.year));
    case "all": {
      const times = decisions.map((d) => new Date(d.createdAt).getTime());
      const earliest = times.length > 0 ? new Date(Math.min(...times)) : now;
      const latest = new Date(Math.max(now.getTime(), ...times));
      return ok({ start: startOfDay(earliest), end: startOfNextDay(latest) });
    }
    case "custom": {
      if (!period.from.trim() || !period.to.trim()) {
        return fail("Choose both a start and an end date.");
      }
      const from = parseDay(period.from);
      const to = parseDay(period.to);
      if (!from || !to) return fail("Enter valid dates.");
      if (from.getTime() > to.getTime()) {
        return fail("The start date must be on or before the end date.");
      }
      return ok({ start: from, end: startOfNextDay(to) });
    }
  }
}

export interface MonthKey {
  year: number;
  month: number;
}

/** Months that have at least one decision, newest first. */
export function monthsWithData(decisions: readonly Decision[]): MonthKey[] {
  const seen = new Map<string, MonthKey>();
  for (const decision of decisions) {
    const date = new Date(decision.createdAt);
    const key = { year: date.getFullYear(), month: date.getMonth() };
    seen.set(`${key.year}-${key.month}`, key);
  }
  return [...seen.values()].sort((a, b) => b.year - a.year || b.month - a.month);
}

/** Years that have at least one decision, newest first. */
export function yearsWithData(decisions: readonly Decision[]): number[] {
  return [...new Set(decisions.map((d) => new Date(d.createdAt).getFullYear()))].sort(
    (a, b) => b - a,
  );
}

export type Granularity = "day" | "month";

export function bucketGranularity(range: DateRange): Granularity {
  const days = (range.end.getTime() - range.start.getTime()) / DAY_MS;
  return days <= MAX_DAILY_BUCKET_DAYS ? "day" : "month";
}
