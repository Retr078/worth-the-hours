import { describe, expect, it } from "vitest";
import {
  filterByRange,
  lastDaysRange,
  monthRange,
  summarize,
  summarizeByTag,
  yearRange,
} from "./analytics";
import type { Decision } from "./types";

let seq = 0;
function decision(overrides: Partial<Decision> = {}): Decision {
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
    createdAt: new Date(2026, 5, 15, 12).toISOString(),
    ...overrides,
  };
}

const at = (y: number, m: number, d: number, h = 12) =>
  new Date(y, m, d, h).toISOString();

describe("ranges", () => {
  it("monthRange covers exactly one calendar month (start inclusive, end exclusive)", () => {
    const r = monthRange(2026, 1); // February
    expect(r.start).toEqual(new Date(2026, 1, 1));
    expect(r.end).toEqual(new Date(2026, 2, 1));
  });

  it("monthRange rolls December into the next year", () => {
    const r = monthRange(2026, 11);
    expect(r.end).toEqual(new Date(2027, 0, 1));
  });

  it("yearRange covers one calendar year", () => {
    const r = yearRange(2026);
    expect(r.start).toEqual(new Date(2026, 0, 1));
    expect(r.end).toEqual(new Date(2027, 0, 1));
  });

  it("lastDaysRange(7) includes today and the 6 days before it", () => {
    const now = new Date(2026, 5, 15, 18, 30);
    const r = lastDaysRange(now, 7);
    expect(r.start).toEqual(new Date(2026, 5, 9));
    expect(r.end).toEqual(new Date(2026, 5, 16));
  });
});

describe("filterByRange", () => {
  const range = monthRange(2026, 5);

  it("keeps decisions inside the range", () => {
    const d = decision({ createdAt: at(2026, 5, 10) });
    expect(filterByRange([d], range)).toEqual([d]);
  });

  it("includes the start boundary and excludes the end boundary", () => {
    const first = decision({ createdAt: new Date(2026, 5, 1).toISOString() });
    const next = decision({ createdAt: new Date(2026, 6, 1).toISOString() });
    expect(filterByRange([first, next], range)).toEqual([first]);
  });

  it("drops decisions outside the range", () => {
    const d = decision({ createdAt: at(2026, 4, 31) });
    expect(filterByRange([d], range)).toEqual([]);
  });

  it("does not mutate the input array", () => {
    const input = [decision(), decision()];
    const copy = [...input];
    filterByRange(input, range);
    expect(input).toEqual(copy);
  });
});

describe("summarize", () => {
  it("returns an empty list for no decisions", () => {
    expect(summarize([])).toEqual([]);
  });

  it("separates spent (buy) from saved (skip) money and hours", () => {
    const result = summarize([
      decision({ outcome: "buy", priceMinor: 1000, hoursCost: 0.5 }),
      decision({ outcome: "buy", priceMinor: 500, hoursCost: 0.25 }),
      decision({ outcome: "skip", priceMinor: 4000, hoursCost: 2 }),
    ]);
    expect(result).toEqual([
      {
        currency: "USD",
        spentMinor: 1500,
        savedMinor: 4000,
        spentHours: 0.75,
        savedHours: 2,
        buyCount: 2,
        skipCount: 1,
      },
    ]);
  });

  it("never sums across currencies", () => {
    const result = summarize([
      decision({ currency: "USD", priceMinor: 1000 }),
      decision({ currency: "EUR", priceMinor: 700 }),
    ]);
    expect(result).toHaveLength(2);
    const usd = result.find((r) => r.currency === "USD");
    const eur = result.find((r) => r.currency === "EUR");
    expect(usd?.spentMinor).toBe(1000);
    expect(eur?.spentMinor).toBe(700);
  });

  it("orders currencies deterministically", () => {
    const result = summarize([
      decision({ currency: "EUR" }),
      decision({ currency: "BRL" }),
      decision({ currency: "USD" }),
    ]);
    expect(result.map((r) => r.currency)).toEqual(["BRL", "EUR", "USD"]);
  });
});

describe("summarizeByTag", () => {
  it("groups totals per tag and currency", () => {
    const result = summarizeByTag([
      decision({ tagId: "food", priceMinor: 1000 }),
      decision({ tagId: "food", priceMinor: 500, outcome: "skip" }),
      decision({ tagId: "rent", priceMinor: 90000 }),
      decision({ tagId: "food", currency: "EUR", priceMinor: 300 }),
    ]);

    const find = (tagId: string, currency: string) =>
      result.find((r) => r.tagId === tagId && r.currency === currency);

    expect(result).toHaveLength(3);
    expect(find("food", "USD")).toMatchObject({
      spentMinor: 1000,
      savedMinor: 500,
      buyCount: 1,
      skipCount: 1,
    });
    expect(find("rent", "USD")?.spentMinor).toBe(90000);
    expect(find("food", "EUR")?.spentMinor).toBe(300);
  });

  it("sorts by spent amount, largest first, within a currency", () => {
    const result = summarizeByTag([
      decision({ tagId: "a", priceMinor: 100 }),
      decision({ tagId: "b", priceMinor: 900 }),
      decision({ tagId: "c", priceMinor: 400 }),
    ]);
    expect(result.map((r) => r.tagId)).toEqual(["b", "c", "a"]);
  });

  it("returns an empty list for no decisions", () => {
    expect(summarizeByTag([])).toEqual([]);
  });
});

describe("ranges in a chosen time zone", () => {
  it("makes a month run from midnight to midnight in that zone", () => {
    const range = monthRange(2026, 5, "America/New_York");
    expect(range.start.toISOString()).toBe("2026-06-01T04:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-07-01T04:00:00.000Z");
  });

  it("makes a year span 365 or 366 days", () => {
    const days = (year: number) => {
      const r = yearRange(year, "UTC");
      return (r.end.getTime() - r.start.getTime()) / 86_400_000;
    };
    expect(days(2025)).toBe(365);
    expect(days(2024)).toBe(366);
  });

  it("includes today when taking the last N days", () => {
    const range = lastDaysRange(new Date("2026-06-15T23:30:00Z"), 3, "Asia/Tokyo");
    // It is already 16 June in Tokyo, so the window is 14 to 16 June.
    expect(range.start.toISOString()).toBe("2026-06-13T15:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-06-16T15:00:00.000Z");
  });
});
