import { describe, expect, it } from "vitest";
import { regretStats, weekSummary } from "./regret";
import type { Decision } from "./types";

const base: Decision = {
  id: "d",
  title: "Thing",
  priceMinor: 1000,
  currency: "USD",
  tagId: "food",
  outcome: "buy",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: 0.5,
  createdAt: "2026-06-10T12:00:00.000Z",
};
const answered = (choice: NonNullable<Decision["followUp"]>["choice"], tagId = "food"): Decision => ({
  ...base,
  tagId,
  outcome: choice === "still-skipped" ? "skip" : "buy",
  followUp: { choice, answeredAt: "2026-06-20T00:00:00.000Z" },
});
const tags = [{ id: "food", name: "Food" }, { id: "fun", name: "Fun" }];

describe("regretStats", () => {
  it("counts only purchases the user gave a verdict on", () => {
    const stats = regretStats(
      [answered("regret"), answered("worth-it"), answered("bought-anyway"), answered("still-skipped"), base],
      tags,
    );
    expect(stats).toMatchObject({ regretted: 1, answered: 2 });
  });

  it("lists tags with the highest share of regret first, then the most answers", () => {
    const stats = regretStats(
      [answered("worth-it"), answered("regret", "fun"), answered("regret", "gone"), answered("regret", "gone")],
      tags,
    );
    expect(stats.byTag.map((t) => [t.name, t.regretted, t.answered])).toEqual([
      ["Untagged", 2, 2],
      ["Fun", 1, 1],
      ["Food", 0, 1],
    ]);
  });

  it("is empty with no answers", () => {
    expect(regretStats([base], tags)).toEqual({ regretted: 0, answered: 0, byTag: [] });
  });
});

describe("weekSummary", () => {
  const now = new Date("2026-06-16T12:00:00.000Z");

  it("totals the last 7 calendar days in one currency", () => {
    const week = weekSummary(
      [
        base,
        { ...base, outcome: "skip", priceMinor: 3000, hoursCost: 1.5 },
        { ...base, createdAt: "2026-06-09T23:59:00.000Z" },
        { ...base, currency: "EUR" },
      ],
      "USD",
      now,
      "UTC",
    );
    expect(week).toMatchObject({ spentMinor: 1000, savedMinor: 3000, savedHours: 1.5, buyCount: 1, skipCount: 1 });
  });
});
