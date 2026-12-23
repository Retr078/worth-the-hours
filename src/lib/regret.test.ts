import { describe, expect, it } from "vitest";
import { regretStats } from "./regret";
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
