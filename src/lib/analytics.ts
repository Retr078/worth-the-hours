import { addDays, browserTimeZone, dayPartsOf, firstOfMonth, startOfDay } from "./calendar";
import type { Currency } from "./currency";
import type { Decision } from "./types";

/** Half-open time range: `start` is inclusive, `end` is exclusive. */
export interface DateRange {
  start: Date;
  end: Date;
}

export interface Summary {
  currency: Currency;
  spentMinor: number;
  savedMinor: number;
  spentHours: number;
  savedHours: number;
  buyCount: number;
  skipCount: number;
}

export interface TagSummary extends Summary {
  tagId: string;
}

/** One calendar month in `timeZone`. `month` is 0-based, like `Date`. */
export function monthRange(
  year: number,
  month: number,
  timeZone: string = browserTimeZone(),
): DateRange {
  return {
    start: startOfDay(firstOfMonth(year, month), timeZone),
    end: startOfDay(firstOfMonth(year, month, 1), timeZone),
  };
}

export function yearRange(year: number, timeZone: string = browserTimeZone()): DateRange {
  return {
    start: startOfDay({ year, month: 0, day: 1 }, timeZone),
    end: startOfDay({ year: year + 1, month: 0, day: 1 }, timeZone),
  };
}

/** The last `days` calendar days in `timeZone`, including the day of `now`. */
export function lastDaysRange(
  now: Date,
  days: number,
  timeZone: string = browserTimeZone(),
): DateRange {
  const today = dayPartsOf(now, timeZone);
  return {
    start: startOfDay(addDays(today, -(days - 1)), timeZone),
    end: startOfDay(addDays(today, 1), timeZone),
  };
}

export function filterByRange(
  decisions: readonly Decision[],
  range: DateRange,
): Decision[] {
  const start = range.start.getTime();
  const end = range.end.getTime();
  return decisions.filter((d) => {
    const t = new Date(d.createdAt).getTime();
    return t >= start && t < end;
  });
}

const emptySummary = (currency: Currency): Summary => ({
  currency,
  spentMinor: 0,
  savedMinor: 0,
  spentHours: 0,
  savedHours: 0,
  buyCount: 0,
  skipCount: 0,
});

function add(summary: Summary, decision: Decision): Summary {
  return decision.outcome === "buy"
    ? {
        ...summary,
        spentMinor: summary.spentMinor + decision.priceMinor,
        spentHours: summary.spentHours + decision.hoursCost,
        buyCount: summary.buyCount + 1,
      }
    : {
        ...summary,
        savedMinor: summary.savedMinor + decision.priceMinor,
        savedHours: summary.savedHours + decision.hoursCost,
        skipCount: summary.skipCount + 1,
      };
}

/** Totals per currency. Amounts in different currencies are never summed. */
export function summarize(decisions: readonly Decision[]): Summary[] {
  const byCurrency = new Map<Currency, Summary>();
  for (const decision of decisions) {
    const current =
      byCurrency.get(decision.currency) ?? emptySummary(decision.currency);
    byCurrency.set(decision.currency, add(current, decision));
  }
  return [...byCurrency.values()].sort((a, b) =>
    a.currency.localeCompare(b.currency),
  );
}

/** Totals per (tag, currency), ordered by currency then spent amount, largest first. */
export function summarizeByTag(decisions: readonly Decision[]): TagSummary[] {
  const groups = new Map<string, TagSummary>();
  for (const decision of decisions) {
    const key = `${decision.currency}:${decision.tagId}`;
    const current: TagSummary = groups.get(key) ?? {
      ...emptySummary(decision.currency),
      tagId: decision.tagId,
    };
    groups.set(key, { ...add(current, decision), tagId: decision.tagId });
  }
  return [...groups.values()].sort(
    (a, b) =>
      a.currency.localeCompare(b.currency) || b.spentMinor - a.spentMinor,
  );
}
