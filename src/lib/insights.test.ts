import { describe, expect, it } from "vitest";
import {
  cumulativeSavedRows,
  formatMetric,
  highlights,
  statusCounts,
  summaryFor,
  tagChartRows,
  timeChartRows,
  timeSeries,
} from "./insights";
import { periodRange } from "./period";
import type { Decision, Tag } from "./types";

let seq = 0;
function decision(overrides: Partial<Decision> = {}): Decision {
  seq += 1;
  return {
    id: `d${seq}`,
    title: `Item ${seq}`,
    priceMinor: 1000,
    currency: "USD",
    tagId: "food",
    outcome: "buy",
    hourlyRateAtDecisionMinor: 2000,
    hoursCost: 0.5,
    createdAt: new Date(2026, 5, 15, 12).toISOString(),
    ...overrides,
  };
}

const day = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).toISOString();

const tags: Tag[] = [
  { id: "food", name: "Food" },
  { id: "fun", name: "Entertainment" },
];

describe("summaryFor", () => {
  it("returns zeros when the currency has no decisions", () => {
    expect(summaryFor([decision({ currency: "EUR" })], "USD")).toEqual({
      currency: "USD",
      spentMinor: 0,
      savedMinor: 0,
      spentHours: 0,
      savedHours: 0,
      buyCount: 0,
      skipCount: 0,
    });
  });

  it("totals only the chosen currency", () => {
    const result = summaryFor(
      [
        decision({ priceMinor: 1000 }),
        decision({ outcome: "skip", priceMinor: 400 }),
        decision({ currency: "EUR", priceMinor: 9999 }),
      ],
      "USD",
    );
    expect(result).toMatchObject({ spentMinor: 1000, savedMinor: 400, buyCount: 1, skipCount: 1 });
  });
});

describe("timeSeries", () => {
  const week = { start: new Date(2026, 5, 9), end: new Date(2026, 5, 16) };

  it("makes one bucket per day, including days with no activity", () => {
    const buckets = timeSeries([], week, "USD");
    expect(buckets).toHaveLength(7);
    expect(buckets[0]).toMatchObject({ key: "2026-06-09", label: "Jun 9", spentMinor: 0 });
    expect(buckets[6].key).toBe("2026-06-15");
  });

  it("adds buys to spent and skips to saved in the right day", () => {
    const buckets = timeSeries(
      [
        decision({ createdAt: day(2026, 5, 10), priceMinor: 1000, hoursCost: 0.5 }),
        decision({ createdAt: day(2026, 5, 10, 20), priceMinor: 500, hoursCost: 0.25 }),
        decision({ createdAt: day(2026, 5, 12), outcome: "skip", priceMinor: 4000, hoursCost: 2 }),
      ],
      week,
      "USD",
    );
    const tenth = buckets.find((b) => b.key === "2026-06-10");
    const twelfth = buckets.find((b) => b.key === "2026-06-12");
    expect(tenth).toMatchObject({ spentMinor: 1500, spentHours: 0.75, savedMinor: 0 });
    expect(twelfth).toMatchObject({ savedMinor: 4000, savedHours: 2, spentMinor: 0 });
  });

  it("ignores decisions outside the range and in other currencies", () => {
    const buckets = timeSeries(
      [
        decision({ createdAt: day(2026, 5, 8) }),
        decision({ createdAt: day(2026, 5, 16) }),
        decision({ createdAt: day(2026, 5, 10), currency: "EUR" }),
      ],
      week,
      "USD",
    );
    expect(buckets.every((b) => b.spentMinor === 0 && b.savedMinor === 0)).toBe(true);
  });

  it("switches to monthly buckets for long ranges", () => {
    const buckets = timeSeries(
      [decision({ createdAt: day(2026, 1, 3), priceMinor: 700 })],
      { start: new Date(2026, 0, 1), end: new Date(2027, 0, 1) },
      "USD",
    );
    expect(buckets).toHaveLength(12);
    expect(buckets[0]).toMatchObject({ key: "2026-01", label: "Jan 2026" });
    expect(buckets[1]).toMatchObject({ key: "2026-02", spentMinor: 700 });
  });

  it("monthly buckets follow a range that does not start on a month boundary", () => {
    const buckets = timeSeries([], { start: new Date(2026, 5, 20), end: new Date(2026, 8, 1) }, "USD");
    expect(buckets.map((b) => b.key)).toEqual(["2026-06", "2026-07", "2026-08"]);
  });
});

describe("chart rows", () => {
  it("converts bucket money to major units, or uses hours", () => {
    const buckets = timeSeries(
      [decision({ createdAt: day(2026, 5, 10), priceMinor: 1250, hoursCost: 0.625 })],
      { start: new Date(2026, 5, 10), end: new Date(2026, 5, 11) },
      "USD",
    );
    expect(timeChartRows(buckets, "money", "USD")).toEqual([
      { label: "Jun 10", spent: 12.5, saved: 0 },
    ]);
    expect(timeChartRows(buckets, "hours", "USD")).toEqual([
      { label: "Jun 10", spent: 0.625, saved: 0 },
    ]);
  });

  it("uses whole units for zero-decimal currencies", () => {
    const buckets = timeSeries(
      [decision({ currency: "JPY", createdAt: day(2026, 5, 10), priceMinor: 1500 })],
      { start: new Date(2026, 5, 10), end: new Date(2026, 5, 11) },
      "JPY",
    );
    expect(timeChartRows(buckets, "money", "JPY")[0].spent).toBe(1500);
  });

  it("builds tag rows with names, largest spend first, for the chosen currency", () => {
    const rows = tagChartRows(
      [
        decision({ tagId: "food", priceMinor: 1000 }),
        decision({ tagId: "fun", priceMinor: 3000 }),
        decision({ tagId: "fun", outcome: "skip", priceMinor: 500 }),
        decision({ tagId: "food", currency: "EUR", priceMinor: 9000 }),
        decision({ tagId: "gone", priceMinor: 200 }),
      ],
      tags,
      "money",
      "USD",
    );
    expect(rows).toEqual([
      { name: "Entertainment", spent: 30, saved: 5 },
      { name: "Food", spent: 10, saved: 0 },
      { name: "Untagged", spent: 2, saved: 0 },
    ]);
  });
});

describe("formatMetric", () => {
  it("formats money values in the currency", () => {
    expect(formatMetric(12.5, "money", "USD")).toBe("$12.50");
    expect(formatMetric(1500, "money", "JPY")).toBe("¥1,500");
  });

  it("formats hours as hours and minutes", () => {
    expect(formatMetric(1.5, "hours", "USD")).toBe("1h 30m");
    expect(formatMetric(0, "hours", "USD")).toBe("0m");
  });
});

describe("highlights", () => {
  it("returns empty highlights when there is nothing in the currency", () => {
    expect(highlights([decision({ currency: "EUR" })], tags, "USD")).toEqual({
      biggestSkip: null,
      biggestBuy: null,
      topTag: null,
      skipShare: null,
      longestSkipStreak: 0,
    });
  });

  it("finds the biggest skipped and biggest bought item", () => {
    const result = highlights(
      [
        decision({ title: "Coat", outcome: "skip", priceMinor: 9000 }),
        decision({ title: "Socks", outcome: "skip", priceMinor: 500 }),
        decision({ title: "Lunch", outcome: "buy", priceMinor: 1500 }),
        decision({ title: "Laptop", outcome: "buy", priceMinor: 90000, currency: "EUR" }),
      ],
      tags,
      "USD",
    );
    expect(result.biggestSkip?.title).toBe("Coat");
    expect(result.biggestBuy?.title).toBe("Lunch");
  });

  it("names the tag with the most money spent", () => {
    const result = highlights(
      [
        decision({ tagId: "food", priceMinor: 1000, hoursCost: 0.5 }),
        decision({ tagId: "fun", priceMinor: 2500, hoursCost: 1.25 }),
        decision({ tagId: "fun", priceMinor: 500, hoursCost: 0.25 }),
        decision({ tagId: "food", outcome: "skip", priceMinor: 99999 }),
      ],
      tags,
      "USD",
    );
    expect(result.topTag).toEqual({
      tagId: "fun",
      name: "Entertainment",
      spentMinor: 3000,
      spentHours: 1.5,
    });
  });

  it("has no top tag when nothing was bought", () => {
    const result = highlights([decision({ outcome: "skip" })], tags, "USD");
    expect(result.topTag).toBeNull();
  });

  it("computes the share of considered money that was skipped", () => {
    const result = highlights(
      [
        decision({ outcome: "skip", priceMinor: 3000 }),
        decision({ outcome: "buy", priceMinor: 1000 }),
      ],
      tags,
      "USD",
    );
    expect(result.skipShare).toBe(0.75);
  });

  it("counts the longest run of consecutive skips in date order", () => {
    const result = highlights(
      [
        decision({ outcome: "skip", createdAt: day(2026, 5, 5) }),
        decision({ outcome: "skip", createdAt: day(2026, 5, 6) }),
        decision({ outcome: "buy", createdAt: day(2026, 5, 7) }),
        decision({ outcome: "skip", createdAt: day(2026, 5, 8) }),
        decision({ outcome: "skip", createdAt: day(2026, 5, 9) }),
        decision({ outcome: "skip", createdAt: day(2026, 5, 10) }),
      ],
      tags,
      "USD",
    );
    expect(result.longestSkipStreak).toBe(3);
  });

  it("does not depend on the order decisions are passed in", () => {
    const input = [
      decision({ outcome: "skip", createdAt: day(2026, 5, 9) }),
      decision({ outcome: "buy", createdAt: day(2026, 5, 7) }),
      decision({ outcome: "skip", createdAt: day(2026, 5, 8) }),
    ];
    const copy = [...input];
    expect(highlights(input, tags, "USD").longestSkipStreak).toBe(2);
    expect(input).toEqual(copy);
  });
});

describe("timeSeries in a chosen time zone", () => {
  const NY = "America/New_York";

  it("puts a late-evening purchase on the day it happened in that zone", () => {
    // 02:30 UTC on 16 June is 22:30 on 15 June in New York.
    const range = periodRange({ kind: "custom", from: "2026-06-14", to: "2026-06-16" }, new Date("2026-06-16T12:00:00Z"), [], NY);
    if (!range.ok) throw new Error(range.error);

    const buckets = timeSeries(
      [decision({ createdAt: "2026-06-16T02:30:00.000Z", priceMinor: 700 })],
      range.value,
      "USD",
      NY,
    );

    expect(buckets.map((b) => b.key)).toEqual(["2026-06-14", "2026-06-15", "2026-06-16"]);
    expect(buckets.find((b) => b.key === "2026-06-15")?.spentMinor).toBe(700);
    expect(buckets.find((b) => b.key === "2026-06-16")?.spentMinor).toBe(0);
  });

  it("has exactly one bucket per calendar day across a daylight-saving change", () => {
    const range = periodRange({ kind: "month", year: 2026, month: 2 }, new Date("2026-03-20T12:00:00Z"), [], NY);
    if (!range.ok) throw new Error(range.error);
    const buckets = timeSeries([], range.value, "USD", NY);
    expect(buckets).toHaveLength(31);
    expect(new Set(buckets.map((b) => b.key)).size).toBe(31);
  });

  it("labels each day with its own date in that zone", () => {
    const range = periodRange({ kind: "custom", from: "2026-06-15", to: "2026-06-16" }, new Date("2026-06-16T12:00:00Z"), [], "Asia/Tokyo");
    if (!range.ok) throw new Error(range.error);
    expect(timeSeries([], range.value, "USD", "Asia/Tokyo").map((b) => b.label)).toEqual([
      "Jun 15",
      "Jun 16",
    ]);
  });

  it("groups long ranges by month, one bucket per month, labelled correctly", () => {
    const range = periodRange({ kind: "year", year: 2026 }, new Date("2026-06-16T12:00:00Z"), [], NY);
    if (!range.ok) throw new Error(range.error);
    const buckets = timeSeries([], range.value, "USD", NY);
    expect(buckets.map((b) => b.label)).toEqual([
      "Jan 2026", "Feb 2026", "Mar 2026", "Apr 2026", "May 2026", "Jun 2026",
      "Jul 2026", "Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026", "Dec 2026",
    ]);
  });
});

describe("cumulativeSavedRows", () => {
  const range = { start: new Date(2026, 5, 10), end: new Date(2026, 5, 13) };
  const decisions = [
    decision({ outcome: "skip", priceMinor: 1000, hoursCost: 0.5, createdAt: day(2026, 5, 10) }),
    decision({ outcome: "buy", priceMinor: 9999, hoursCost: 5, createdAt: day(2026, 5, 11) }),
    decision({ outcome: "skip", priceMinor: 2550, hoursCost: 1.25, createdAt: day(2026, 5, 12) }),
    decision({ outcome: "skip", currency: "EUR", priceMinor: 7000, hoursCost: 3, createdAt: day(2026, 5, 12) }),
  ];

  it("adds up what was saved so far, one row per bucket, with no gaps", () => {
    const buckets = timeSeries(decisions, range, "USD");
    expect(cumulativeSavedRows(buckets, "money", "USD")).toEqual([
      { label: "Jun 10", saved: 10 },
      { label: "Jun 11", saved: 10 },
      { label: "Jun 12", saved: 35.5 },
    ]);
  });

  it("counts life-hours reclaimed in hours mode", () => {
    const buckets = timeSeries(decisions, range, "USD");
    expect(cumulativeSavedRows(buckets, "hours", "USD").map((r) => r.saved)).toEqual([0.5, 0.5, 1.75]);
  });

  it("keeps currencies apart", () => {
    const buckets = timeSeries(decisions, range, "EUR");
    expect(cumulativeSavedRows(buckets, "money", "EUR").at(-1)?.saved).toBe(70);
  });

  it("is empty for no buckets", () => {
    expect(cumulativeSavedRows([], "money", "USD")).toEqual([]);
  });
});

describe("statusCounts", () => {
  const waitingItem = (currency: "USD" | "EUR") => ({
    id: `w${currency}`,
    title: "Lamp",
    priceMinor: 1000,
    currency,
    tagId: "food",
    createdAt: "2026-06-10T00:00:00.000Z",
    askAgainOn: "2026-06-13",
  });

  it("counts bought, skipped and waiting for one currency", () => {
    const decisions = [
      decision({ outcome: "buy" }),
      decision({ outcome: "buy" }),
      decision({ outcome: "skip" }),
      decision({ outcome: "skip", currency: "EUR" }),
    ];
    expect(statusCounts(decisions, [waitingItem("USD"), waitingItem("EUR")], "USD")).toEqual({
      bought: 2,
      skipped: 1,
      waiting: 1,
    });
  });

  it("is all zero with no data", () => {
    expect(statusCounts([], [], "USD")).toEqual({ bought: 0, skipped: 0, waiting: 0 });
  });
});
