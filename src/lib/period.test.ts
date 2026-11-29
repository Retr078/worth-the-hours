import { describe, expect, it } from "vitest";
import {
  bucketGranularity,
  monthsWithData,
  periodRange,
  yearsWithData,
  type Period,
} from "./period";
import type { Decision } from "./types";

const now = new Date(2026, 5, 15, 18, 30); // 15 June 2026

let seq = 0;
function decision(createdAt: Date, overrides: Partial<Decision> = {}): Decision {
  seq += 1;
  return {
    id: `d${seq}`,
    title: "Item",
    priceMinor: 1000,
    currency: "USD",
    tagId: "food",
    outcome: "buy",
    hourlyRateAtDecisionMinor: 2000,
    hoursCost: 0.5,
    createdAt: createdAt.toISOString(),
    ...overrides,
  };
}

function range(period: Period, decisions: Decision[] = []) {
  const result = periodRange(period, now, decisions);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe("periodRange", () => {
  it("last 7 days includes today and the 6 days before", () => {
    expect(range({ kind: "last", days: 7 })).toEqual({
      start: new Date(2026, 5, 9),
      end: new Date(2026, 5, 16),
    });
  });

  it("last 30 days includes today and the 29 days before", () => {
    expect(range({ kind: "last", days: 30 })).toEqual({
      start: new Date(2026, 4, 17),
      end: new Date(2026, 5, 16),
    });
  });

  it("covers one calendar month", () => {
    expect(range({ kind: "month", year: 2026, month: 1 })).toEqual({
      start: new Date(2026, 1, 1),
      end: new Date(2026, 2, 1),
    });
  });

  it("covers one calendar year", () => {
    expect(range({ kind: "year", year: 2025 })).toEqual({
      start: new Date(2025, 0, 1),
      end: new Date(2026, 0, 1),
    });
  });

  it("all time starts on the day of the oldest decision and ends after today", () => {
    const decisions = [
      decision(new Date(2026, 2, 3, 15)),
      decision(new Date(2026, 4, 1)),
    ];
    expect(range({ kind: "all" }, decisions)).toEqual({
      start: new Date(2026, 2, 3),
      end: new Date(2026, 5, 16),
    });
  });

  it("all time with no decisions is just today", () => {
    expect(range({ kind: "all" })).toEqual({
      start: new Date(2026, 5, 15),
      end: new Date(2026, 5, 16),
    });
  });

  it("all time also covers a decision dated after now", () => {
    const future = decision(new Date(2026, 6, 4, 9));
    expect(range({ kind: "all" }, [future]).end).toEqual(new Date(2026, 6, 5));
  });

  it("custom range includes both the first and the last day", () => {
    expect(range({ kind: "custom", from: "2026-06-01", to: "2026-06-10" })).toEqual({
      start: new Date(2026, 5, 1),
      end: new Date(2026, 5, 11),
    });
  });

  it("custom range may be a single day", () => {
    expect(range({ kind: "custom", from: "2026-06-05", to: "2026-06-05" })).toEqual({
      start: new Date(2026, 5, 5),
      end: new Date(2026, 5, 6),
    });
  });

  it.each([
    ["missing start", { kind: "custom", from: "", to: "2026-06-10" }],
    ["missing end", { kind: "custom", from: "2026-06-01", to: "" }],
    ["impossible date", { kind: "custom", from: "2026-13-01", to: "2026-06-10" }],
    ["not a date", { kind: "custom", from: "soon", to: "2026-06-10" }],
    ["reversed dates", { kind: "custom", from: "2026-06-10", to: "2026-06-01" }],
  ] as [string, Period][])("rejects a custom range with %s", (_label, period) => {
    expect(periodRange(period, now, []).ok).toBe(false);
  });
});

describe("monthsWithData / yearsWithData", () => {
  const decisions = [
    decision(new Date(2025, 11, 20)),
    decision(new Date(2026, 1, 3)),
    decision(new Date(2026, 1, 28)),
    decision(new Date(2026, 5, 1)),
  ];

  it("lists each month that has decisions once, newest first", () => {
    expect(monthsWithData(decisions)).toEqual([
      { year: 2026, month: 5 },
      { year: 2026, month: 1 },
      { year: 2025, month: 11 },
    ]);
  });

  it("lists each year that has decisions once, newest first", () => {
    expect(yearsWithData(decisions)).toEqual([2026, 2025]);
  });

  it("returns empty lists for no decisions", () => {
    expect(monthsWithData([])).toEqual([]);
    expect(yearsWithData([])).toEqual([]);
  });
});

describe("bucketGranularity", () => {
  it("uses days for ranges up to about two months", () => {
    expect(bucketGranularity({ start: new Date(2026, 5, 1), end: new Date(2026, 6, 1) })).toBe(
      "day",
    );
  });

  it("uses months for longer ranges", () => {
    expect(bucketGranularity({ start: new Date(2026, 0, 1), end: new Date(2027, 0, 1) })).toBe(
      "month",
    );
  });
});
