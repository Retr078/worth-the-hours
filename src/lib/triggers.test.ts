import { describe, expect, it } from "vitest";
import {
  contextRates,
  heatmap,
  MIN_ENTRIES,
  MIN_GROUP,
  TIME_BLOCKS,
  timeBlockOf,
  topTriggers,
  unlockStatus,
} from "./triggers";
import type { Context, Decision } from "./types";

let seq = 0;
function entry(overrides: Partial<Decision> = {}): Decision {
  seq += 1;
  return {
    id: `d${seq}`,
    title: `Item ${seq}`,
    priceMinor: 1000,
    currency: "USD",
    tagId: "t1",
    outcome: "buy",
    hourlyRateAtDecisionMinor: 2000,
    hoursCost: 0.5,
    createdAt: "2026-06-15T12:00:00.000Z",
    loggedAt: "2026-06-15T12:00:00.000Z", // a Monday, midday
    ...overrides,
  };
}

const many = (count: number, overrides: Partial<Decision> = {}) =>
  Array.from({ length: count }, () => entry(overrides));

const withContext = (context: Context, outcome: "buy" | "skip") => entry({ context, outcome });

describe("time blocks", () => {
  it("covers every hour exactly once, in order", () => {
    const hours = Array.from({ length: 24 }, (_, hour) => TIME_BLOCKS.filter((b) => hour >= b.from && hour < b.to));
    expect(hours.every((blocks) => blocks.length === 1)).toBe(true);
    expect(TIME_BLOCKS).toHaveLength(6);
  });

  it.each([
    [0, "night"],
    [5, "night"],
    [6, "morning"],
    [10, "morning"],
    [11, "midday"],
    [13, "midday"],
    [14, "afternoon"],
    [17, "afternoon"],
    [18, "evening"],
    [21, "evening"],
    [22, "late"],
    [23, "late"],
  ])("puts hour %i in %s", (hour, id) => {
    expect(TIME_BLOCKS[timeBlockOf(hour)].id).toBe(id);
  });
});

describe("unlockStatus", () => {
  it("is locked below the minimum and says how many more are needed", () => {
    expect(unlockStatus(many(MIN_ENTRIES - 1), "UTC")).toEqual({ unlocked: false, count: 14, needed: 1 });
  });

  it("unlocks at the minimum", () => {
    expect(unlockStatus(many(MIN_ENTRIES), "UTC")).toEqual({ unlocked: true, count: 15, needed: 0 });
  });

  it("does not count entries without a real logging time", () => {
    const old = many(10, { loggedAt: undefined });
    expect(unlockStatus([...old, ...many(3)], "UTC")).toEqual({ unlocked: false, count: 3, needed: 12 });
  });

  it("does not count entries backdated to an earlier day", () => {
    const backdated = many(20, { createdAt: "2026-06-10T12:00:00.000Z" });
    expect(unlockStatus(backdated, "UTC").count).toBe(0);
  });

  it("counts a parked item decided on a later day", () => {
    const decidedLater = many(MIN_ENTRIES, { createdAt: "2026-06-18T12:00:00.000Z" });
    expect(unlockStatus(decidedLater, "UTC").unlocked).toBe(true);
  });

  it("counts every currency, since a count is not money", () => {
    const mixed = [...many(8), ...many(7, { currency: "EUR" })];
    expect(unlockStatus(mixed, "UTC").unlocked).toBe(true);
  });
});

describe("heatmap", () => {
  it("counts entries and purchases per time block and weekday in the given zone", () => {
    const rows = heatmap(
      [
        entry({ loggedAt: "2026-06-15T12:00:00.000Z" }), // Mon midday UTC
        entry({ loggedAt: "2026-06-15T12:30:00.000Z", outcome: "skip" }),
        entry({ loggedAt: "2026-06-15T23:30:00.000Z" }), // Mon late UTC, Tue morning Tokyo
        entry({ loggedAt: undefined }),
      ],
      "UTC",
    );
    const midday = TIME_BLOCKS.findIndex((b) => b.id === "midday");
    const late = TIME_BLOCKS.findIndex((b) => b.id === "late");
    expect(rows.cells[midday][0]).toEqual({ total: 2, bought: 1 });
    expect(rows.cells[late][0]).toEqual({ total: 1, bought: 1 });
    expect(rows.total).toBe(3);
    expect(rows.maxTotal).toBe(2);

    const at = "2026-06-15T23:30:00.000Z";
    const tokyo = heatmap([entry({ createdAt: at, loggedAt: at })], "Asia/Tokyo");
    const morning = TIME_BLOCKS.findIndex((b) => b.id === "morning");
    expect(tokyo.cells[morning][1]).toEqual({ total: 1, bought: 1 });
  });

  it("leaves out backdated entries", () => {
    const rows = heatmap([entry({ createdAt: "2026-06-10T12:00:00.000Z" })], "UTC");
    expect(rows.total).toBe(0);
  });

  it("places midnight on Sunday, and follows daylight saving", () => {
    const at = (loggedAt: string, zone: string) => heatmap([entry({ loggedAt, createdAt: loggedAt })], zone);
    expect(at("2026-06-21T00:00:00.000Z", "UTC").cells[0][6].total).toBe(1);
    // 10:30Z is 5:30am in New York before the March change and 6:30am after it.
    expect(at("2026-03-07T10:30:00.000Z", "America/New_York").cells[0][5].total).toBe(1);
    expect(at("2026-03-08T10:30:00.000Z", "America/New_York").cells[1][6].total).toBe(1);
  });

  it("is a full grid of zeros when empty", () => {
    const rows = heatmap([], "UTC");
    expect(rows.cells).toHaveLength(6);
    expect(rows.cells.every((row) => row.length === 7 && row.every((c) => c.total === 0))).toBe(true);
    expect(rows.maxTotal).toBe(0);
  });
});

describe("contextRates", () => {
  it("shows only groups with enough entries, with skip and buy rates", () => {
    const decisions = [
      ...Array.from({ length: 3 }, () => withContext({ mood: "bored" }, "buy")),
      ...Array.from({ length: 2 }, () => withContext({ mood: "bored" }, "skip")),
      ...Array.from({ length: MIN_GROUP - 1 }, () => withContext({ mood: "sad" }, "buy")),
    ];
    expect(contextRates(decisions)).toEqual([
      {
        key: "mood",
        value: "bored",
        label: "Bored",
        group: "Mood",
        bought: 3,
        skipped: 2,
        total: 5,
        skipRate: 0.4,
        buyRate: 0.6,
      },
    ]);
  });

  it("counts an entry once per context it has, and ignores ones without", () => {
    const decisions = [
      ...Array.from({ length: 5 }, () => withContext({ mood: "bored", place: "home" }, "buy")),
      ...many(4),
    ];
    const rows = contextRates(decisions);
    expect(rows.map((r) => `${r.key}:${r.value}`).sort()).toEqual(["mood:bored", "place:home"]);
    expect(rows.every((r) => r.total === 5)).toBe(true);
  });

  it("leaves out entries with no logging time", () => {
    expect(contextRates(Array.from({ length: 6 }, () => entry({ context: { mood: "sad" }, loggedAt: undefined })))).toEqual([]);
  });

  it("keeps backdated entries, whose context still describes the purchase", () => {
    const backdated = many(MIN_GROUP, { context: { mood: "sad" }, createdAt: "2026-06-10T12:00:00.000Z" });
    expect(contextRates(backdated)).toHaveLength(1);
  });

  it("orders the biggest groups first", () => {
    const decisions = [
      ...Array.from({ length: 5 }, () => withContext({ mood: "sad" }, "buy")),
      ...Array.from({ length: 7 }, () => withContext({ mood: "tired" }, "skip")),
    ];
    expect(contextRates(decisions).map((r) => r.value)).toEqual(["tired", "sad"]);
  });
});

describe("topTriggers", () => {
  it("ranks the contexts that came with the most purchases, with enough entries", () => {
    const decisions = [
      ...Array.from({ length: 6 }, () => withContext({ source: "ad" }, "buy")),
      ...Array.from({ length: 3 }, () => withContext({ source: "social" }, "buy")),
      ...Array.from({ length: 3 }, () => withContext({ source: "social" }, "skip")),
      ...Array.from({ length: 5 }, () => withContext({ source: "browsing" }, "skip")),
      ...Array.from({ length: 4 }, () => withContext({ place: "work" }, "buy")),
    ];
    expect(topTriggers(decisions)).toEqual([
      { key: "source", value: "ad", label: "Ad", group: "What prompted it?", bought: 6, total: 6 },
      { key: "source", value: "social", label: "Social media", group: "What prompted it?", bought: 3, total: 6 },
    ]);
  });

  it("is empty when nothing qualifies, and keeps at most five", () => {
    expect(topTriggers(many(20))).toEqual([]);
    const lots = (["happy", "bored", "stressed", "tired", "sad"] as const).flatMap((mood) =>
      Array.from({ length: 5 }, () => withContext({ mood }, "buy")),
    );
    const more = [...lots, ...Array.from({ length: 5 }, () => withContext({ device: "phone" }, "buy"))];
    expect(topTriggers(more)).toHaveLength(5);
  });
});
