import { describe, expect, it } from "vitest";
import {
  bucketGranularity,
  monthsWithData,
  periodRange,
  yearsWithData,
  type Period,
} from "./period";
import { addDays } from "./calendar";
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

describe("periods in a chosen time zone", () => {
  const NY = "America/New_York";
  const instant = (iso: string) => new Date(iso);

  it("starts and ends the last-7-days window at midnight in that zone", () => {
    // 03:00 UTC on 16 June is still the evening of 15 June in New York.
    const range = periodRange({ kind: "last", days: 7 }, instant("2026-06-16T03:00:00Z"), [], NY);
    expect(range.ok && range.value.start.toISOString()).toBe("2026-06-09T04:00:00.000Z");
    expect(range.ok && range.value.end.toISOString()).toBe("2026-06-16T04:00:00.000Z");
  });

  it("gives the same moment a different day in a zone ahead of UTC", () => {
    // 23:30 UTC on 15 June is already 08:30 on 16 June in Tokyo.
    const range = periodRange({ kind: "last", days: 7 }, instant("2026-06-15T23:30:00Z"), [], "Asia/Tokyo");
    expect(range.ok && range.value.start.toISOString()).toBe("2026-06-09T15:00:00.000Z");
    expect(range.ok && range.value.end.toISOString()).toBe("2026-06-16T15:00:00.000Z");
  });

  it("uses the real month length, so February follows the leap year", () => {
    const days = (year: number) => {
      const range = periodRange({ kind: "month", year, month: 1 }, now, [], "UTC");
      return range.ok ? (range.value.end.getTime() - range.value.start.getTime()) / 86_400_000 : -1;
    };
    expect(days(2024)).toBe(29);
    expect(days(2026)).toBe(28);
  });

  it("counts a custom range inclusively in that zone", () => {
    const range = periodRange({ kind: "custom", from: "2026-06-10", to: "2026-06-10" }, now, [], NY);
    expect(range.ok && range.value.start.toISOString()).toBe("2026-06-10T04:00:00.000Z");
    expect(range.ok && range.value.end.toISOString()).toBe("2026-06-11T04:00:00.000Z");
  });

  it("rejects a custom date that is not on the calendar", () => {
    const range = periodRange({ kind: "custom", from: "2026-02-30", to: "2026-03-05" }, now, [], NY);
    expect(range.ok).toBe(false);
  });

  it("lists months and years by the zone's calendar, not the browser's", () => {
    // 01:00 UTC on 1 July is still June in New York.
    const late = [decision(new Date("2026-07-01T01:00:00Z"))];
    expect(monthsWithData(late, NY)).toEqual([{ year: 2026, month: 5 }]);
    expect(monthsWithData(late, "UTC")).toEqual([{ year: 2026, month: 6 }]);
    const newYear = [decision(new Date("2027-01-01T03:00:00Z"))];
    expect(yearsWithData(newYear, NY)).toEqual([2026]);
    expect(yearsWithData(newYear, "UTC")).toEqual([2027]);
  });
});

describe("bucketGranularity around the 62-day limit", () => {
  const NY = "America/New_York";
  const rangeOfDays = (start: { year: number; month: number; day: number }, days: number) => {
    const r = periodRange(
      {
        kind: "custom",
        from: `${start.year}-${String(start.month + 1).padStart(2, "0")}-${String(start.day).padStart(2, "0")}`,
        to: (() => {
          const end = addDays(start, days - 1);
          return `${end.year}-${String(end.month + 1).padStart(2, "0")}-${String(end.day).padStart(2, "0")}`;
        })(),
      },
      now,
      [],
      NY,
    );
    if (!r.ok) throw new Error(r.error);
    return r.value;
  };

  it("keeps exactly 62 days daily and switches to monthly at 63, whatever the season", () => {
    // Winter ranges, spring-forward ranges and fall-back ranges all behave the same.
    for (const start of [
      { year: 2026, month: 0, day: 5 },
      { year: 2026, month: 2, day: 1 }, // contains the 8 March spring-forward
      { year: 2026, month: 9, day: 20 }, // contains the 1 November fall-back
    ]) {
      expect(bucketGranularity(rangeOfDays(start, 62), NY), JSON.stringify(start)).toBe("day");
      expect(bucketGranularity(rangeOfDays(start, 63), NY), JSON.stringify(start)).toBe("month");
    }
  });
});
