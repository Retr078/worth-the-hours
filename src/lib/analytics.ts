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

/** One calendar month in local time. `month` is 0-based, like `Date`. */
export function monthRange(year: number, month: number): DateRange {
  return { start: new Date(year, month, 1), end: new Date(year, month + 1, 1) };
}

export function yearRange(year: number): DateRange {
  return { start: new Date(year, 0, 1), end: new Date(year + 1, 0, 1) };
}

/** The last `days` calendar days, including the day of `now`. */
export function lastDaysRange(now: Date, days: number): DateRange {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  return { start: new Date(y, m, d - (days - 1)), end: new Date(y, m, d + 1) };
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
