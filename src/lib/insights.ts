import { summarize, summarizeByTag, type DateRange, type Summary } from "./analytics";
import { minorUnitExponent, type Currency } from "./currency";
import { formatHours } from "./hours";
import { bucketGranularity } from "./period";
import type { Decision, Tag } from "./types";

/** What a chart plots: money (in the chosen currency) or hours of work. */
export type Metric = "money" | "hours";

const UNTAGGED = "Untagged";

/** Formats a chart value: money in the currency, or hours as "1h 30m". */
export function formatMetric(value: number, metric: Metric, currency: Currency): string {
  return metric === "money"
    ? new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value)
    : formatHours(value);
}

const forCurrency = (decisions: readonly Decision[], currency: Currency) =>
  decisions.filter((d) => d.currency === currency);

const toMajor = (amountMinor: number, currency: Currency) =>
  amountMinor / 10 ** minorUnitExponent(currency);

/** Totals for one currency; zeros when it has no decisions. Never mixes currencies. */
export function summaryFor(decisions: readonly Decision[], currency: Currency): Summary {
  return (
    summarize(forCurrency(decisions, currency))[0] ?? {
      currency,
      spentMinor: 0,
      savedMinor: 0,
      spentHours: 0,
      savedHours: 0,
      buyCount: 0,
      skipCount: 0,
    }
  );
}

export interface Bucket {
  key: string;
  label: string;
  spentMinor: number;
  savedMinor: number;
  spentHours: number;
  savedHours: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

const dayLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" });

/**
 * Spent and saved per day (short ranges) or per month (long ranges) for one
 * currency. Buckets with no activity are included so the chart has no gaps.
 */
export function timeSeries(
  decisions: readonly Decision[],
  range: DateRange,
  currency: Currency,
): Bucket[] {
  const daily = bucketGranularity(range) === "day";
  const keyOf = daily ? dayKey : monthKey;

  const buckets = new Map<string, Bucket>();
  const empty = (key: string, label: string): Bucket => ({
    key,
    label,
    spentMinor: 0,
    savedMinor: 0,
    spentHours: 0,
    savedHours: 0,
  });

  if (daily) {
    for (
      let d = new Date(range.start);
      d < range.end;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
    ) {
      buckets.set(dayKey(d), empty(dayKey(d), dayLabel.format(d)));
    }
  } else {
    for (
      let d = new Date(range.start.getFullYear(), range.start.getMonth(), 1);
      d < range.end;
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1)
    ) {
      buckets.set(monthKey(d), empty(monthKey(d), monthLabel.format(d)));
    }
  }

  for (const decision of forCurrency(decisions, currency)) {
    const created = new Date(decision.createdAt);
    if (created < range.start || created >= range.end) continue;
    const key = keyOf(created);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    buckets.set(
      key,
      decision.outcome === "buy"
        ? {
            ...bucket,
            spentMinor: bucket.spentMinor + decision.priceMinor,
            spentHours: bucket.spentHours + decision.hoursCost,
          }
        : {
            ...bucket,
            savedMinor: bucket.savedMinor + decision.priceMinor,
            savedHours: bucket.savedHours + decision.hoursCost,
          },
    );
  }

  return [...buckets.values()];
}

export interface TimeRow {
  label: string;
  spent: number;
  saved: number;
}

export interface TagRow {
  name: string;
  spent: number;
  saved: number;
}

export function timeChartRows(
  buckets: readonly Bucket[],
  metric: Metric,
  currency: Currency,
): TimeRow[] {
  return buckets.map((b) =>
    metric === "money"
      ? { label: b.label, spent: toMajor(b.spentMinor, currency), saved: toMajor(b.savedMinor, currency) }
      : { label: b.label, spent: b.spentHours, saved: b.savedHours },
  );
}

/** One row per tag for one currency, largest spend first. */
export function tagChartRows(
  decisions: readonly Decision[],
  tags: readonly Tag[],
  metric: Metric,
  currency: Currency,
): TagRow[] {
  const names = new Map(tags.map((t) => [t.id, t.name]));
  return summarizeByTag(forCurrency(decisions, currency)).map((s) => ({
    name: names.get(s.tagId) ?? UNTAGGED,
    spent: metric === "money" ? toMajor(s.spentMinor, currency) : s.spentHours,
    saved: metric === "money" ? toMajor(s.savedMinor, currency) : s.savedHours,
  }));
}

export interface Highlights {
  biggestSkip: Decision | null;
  biggestBuy: Decision | null;
  topTag: { tagId: string; name: string; spentMinor: number; spentHours: number } | null;
  /** Share (0 to 1) of the money considered that was skipped; null if nothing was logged. */
  skipShare: number | null;
  longestSkipStreak: number;
}

/** The larger price wins; on a tie the more recent decision does. */
function biggest(decisions: readonly Decision[]): Decision | null {
  return decisions.reduce<Decision | null>(
    (best, d) =>
      best === null ||
      d.priceMinor > best.priceMinor ||
      (d.priceMinor === best.priceMinor && d.createdAt > best.createdAt)
        ? d
        : best,
    null,
  );
}

/** Notable facts about one currency's decisions, for the highlight cards. */
export function highlights(
  decisions: readonly Decision[],
  tags: readonly Tag[],
  currency: Currency,
): Highlights {
  const scoped = forCurrency(decisions, currency);
  const summary = summaryFor(scoped, currency);

  const top = summarizeByTag(scoped).find((s) => s.spentMinor > 0);
  const names = new Map(tags.map((t) => [t.id, t.name]));

  const considered = summary.spentMinor + summary.savedMinor;

  let longest = 0;
  let current = 0;
  const chronological = [...scoped].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const decision of chronological) {
    current = decision.outcome === "skip" ? current + 1 : 0;
    longest = Math.max(longest, current);
  }

  return {
    biggestSkip: biggest(scoped.filter((d) => d.outcome === "skip")),
    biggestBuy: biggest(scoped.filter((d) => d.outcome === "buy")),
    topTag: top
      ? {
          tagId: top.tagId,
          name: names.get(top.tagId) ?? UNTAGGED,
          spentMinor: top.spentMinor,
          spentHours: top.spentHours,
        }
      : null,
    skipShare: considered > 0 ? summary.savedMinor / considered : null,
    longestSkipStreak: longest,
  };
}
