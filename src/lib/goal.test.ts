import { describe, expect, it } from "vitest";
import { createBackup, parseBackup } from "./backup";
import { goalProgress, withGoal, withoutGoal } from "./goal";
import type { Decision, Settings } from "./types";

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
};
const now = new Date("2026-06-10T12:00:00.000Z");
const set = (s: Settings, name: string, amount: string, at = now) => {
  const result = withGoal(s, "USD", name, amount, at);
  if (!result.ok) throw new Error(result.error);
  return result.value;
};
const skip: Decision = {
  id: "d",
  title: "Thing",
  priceMinor: 3000,
  currency: "USD",
  tagId: "t",
  outcome: "skip",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: 1.5,
  createdAt: "2026-06-11T12:00:00.000Z",
};

describe("savings goal", () => {
  it("stores the target for one currency, counting from now", () => {
    expect(set(settings, " Trip ", "500").goals).toEqual({
      USD: { name: "Trip", targetMinor: 50000, since: now.toISOString() },
    });
  });

  it("keeps the start date when the goal is edited", () => {
    const edited = set(set(settings, "Trip", "500"), "Bike", "800", new Date("2026-07-01T00:00:00Z"));
    expect(edited.goals?.USD).toEqual({ name: "Bike", targetMinor: 80000, since: now.toISOString() });
  });

  it.each([["", "500"], ["Trip", "0"], ["Trip", "abc"]])("rejects name %j amount %j", (name, amount) => {
    expect(withGoal(settings, "USD", name, amount, now).ok).toBe(false);
  });

  it("is filled only by skips in its currency made since it was set", () => {
    const goal = set(settings, "Trip", "50").goals!.USD!;
    const progress = goalProgress(goal, "USD", [
      skip,
      { ...skip, createdAt: "2026-06-09T12:00:00.000Z" },
      { ...skip, currency: "EUR" },
      { ...skip, outcome: "buy" },
    ]);
    expect(progress).toEqual({ savedMinor: 3000, leftMinor: 2000 });
    expect(goalProgress(goal, "USD", [skip, skip])).toEqual({ savedMinor: 6000, leftMinor: 0 });
  });

  it("can be removed, and travels in the save file", () => {
    const withTrip = set(settings, "Trip", "500");
    expect(withoutGoal(withTrip, "USD").goals).toEqual({});
    const parsed = parseBackup(createBackup({ settings: withTrip, tags: [], decisions: [], waiting: [] }, now));
    expect(parsed.ok && parsed.value.settings?.goals).toEqual(withTrip.goals);
  });
});
