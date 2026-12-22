import { describe, expect, it } from "vitest";
import { createBackup, parseBackup } from "./backup";
import { buildDecision, rebuildDecision } from "./decision";
import {
  delayLookup,
  delayText,
  formatDelay,
  goalEta,
  goalProgress,
  selectedGoal,
  withGoal,
  withoutGoal,
  withSelectedGoal,
  type GoalFormValues,
} from "./goal";
import { settingsSchema } from "./schemas";
import type { Decision, Settings } from "./types";

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
};
const now = new Date("2026-12-11T12:00:00.000Z");
const trip: GoalFormValues = { id: "a", name: "Trip", amountText: "500", monthlyText: "100" };
const bike: GoalFormValues = { id: "b", name: "Bike", amountText: "800", monthlyText: "" };
const set = (s: Settings, values: GoalFormValues, at = now) => {
  const result = withGoal(s, "USD", values, at);
  if (!result.ok) throw new Error(result.error);
  return result.value;
};
const two = set(set(settings, trip), bike);
const input = { title: "Thing", priceMinor: 3000, currency: "USD", tagId: "t", outcome: "skip" } as const;
const decide = (s: Settings, id = "d"): Decision => {
  const result = buildDecision(input, s, now, id);
  if (!result.ok) throw new Error(result.error);
  return result.value;
};

describe("savings goals", () => {
  it("adds goals, keeping the first one selected", () => {
    expect(two.goals?.USD?.items.map((g) => g.name)).toEqual(["Trip", "Bike"]);
    expect(selectedGoal(two, "USD")).toEqual({
      id: "a",
      name: "Trip",
      targetMinor: 50000,
      monthlyMinor: 10000,
      since: now.toISOString(),
    });
    expect(two.goals?.USD?.items[1]).not.toHaveProperty("monthlyMinor");
  });

  it("keeps the start date when a goal is edited", () => {
    const edited = set(two, { ...trip, name: "Japan" }, new Date("2027-01-01T00:00:00Z"));
    expect(selectedGoal(edited, "USD")).toMatchObject({ name: "Japan", since: now.toISOString() });
    expect(edited.goals?.USD?.items).toHaveLength(2);
  });

  it.each([
    { name: "" },
    { amountText: "0" },
    { amountText: "abc" },
    { monthlyText: "abc" },
  ])("rejects %o", (patch) => {
    expect(withGoal(settings, "USD", { ...trip, ...patch }, now).ok).toBe(false);
  });

  it("does not bring back a goal that was removed while being edited", () => {
    const removed = withoutGoal(two, "USD", "a");
    expect(withGoal(removed, "USD", { ...trip, editing: true }, now).ok).toBe(false);
  });

  it("selects and removes", () => {
    const picked = withSelectedGoal(two, "USD", "b");
    expect(picked.ok && selectedGoal(picked.value, "USD")?.name).toBe("Bike");
    expect(withSelectedGoal(two, "USD", "gone").ok).toBe(false);
    // Removing the selected goal moves the selection to another.
    expect(selectedGoal(withoutGoal(two, "USD", "a"), "USD")?.name).toBe("Bike");
    expect(withoutGoal(set(settings, trip), "USD", "a").goals).toEqual({});
  });

  it("counts a skip toward the goal selected when it was made", () => {
    const skip = decide(two);
    expect(skip.goalId).toBe("a");
    const [first, second] = two.goals!.USD!.items;
    expect(goalProgress(first, "USD", [skip])).toEqual({ savedMinor: 3000, leftMinor: 47000 });
    expect(goalProgress(second, "USD", [skip]).savedMinor).toBe(0);
  });

  it("ignores buys, other currencies and earlier skips", () => {
    const goal = selectedGoal(two, "USD")!;
    const skip = decide(two);
    const progress = goalProgress(goal, "USD", [
      { ...skip, outcome: "buy" },
      { ...skip, currency: "EUR" },
      { ...skip, createdAt: "2026-12-10T12:00:00.000Z" },
    ]);
    expect(progress.savedMinor).toBe(0);
  });

  it("moves a decision to the other currency's goal when its currency is edited", () => {
    const withEuro: Settings = {
      ...two,
      rates: { ...two.rates, EUR: { hourlyRateMinor: 1500, source: { mode: "hourly" } } },
      goals: {
        ...two.goals,
        EUR: { selectedId: "e", items: [{ id: "e", name: "Euro", targetMinor: 1, since: now.toISOString() }] },
      },
    };
    const edited = rebuildDecision(decide(withEuro), { ...input, currency: "EUR" }, withEuro, now);
    expect(edited.ok && edited.value.goalId).toBe("e");
  });
});

describe("a goal saved before there were several", () => {
  const old = { name: "Trip", targetMinor: 10000, since: "2026-01-01T00:00:00.000Z" };
  const migrated = settingsSchema.parse({ ...settings, goals: { USD: old } });

  it("becomes the selected goal", () => {
    expect(selectedGoal(migrated, "USD")).toEqual({ ...old, id: "first" });
  });

  it("keeps the progress of decisions that name no goal", () => {
    const skip = { ...decide(settings), goalId: undefined };
    expect(goalProgress(selectedGoal(migrated, "USD")!, "USD", [skip]).savedMinor).toBe(3000);
  });

  it("travels in the save file", () => {
    const data = { settings: migrated, tags: [], decisions: [], waiting: [] };
    const parsed = parseBackup(createBackup(data, now));
    expect(parsed.ok && parsed.value.settings?.goals).toEqual(migrated.goals);
  });
});

describe("goal dates", () => {
  const date = (d: Date | null) => d?.toISOString().slice(0, 10);

  it("dates the goal with and without the purchase", () => {
    const eta = goalEta(40000, 10000, 5000, now);
    expect(eta.kind).toBe("dated");
    if (eta.kind !== "dated") return;
    expect(date(eta.date)).toBe("2027-04-12");
    expect(date(eta.dateWith)).toBe("2027-04-27");
    expect(eta.delayDays).toBe(15);
  });

  it("says never without a monthly amount, and reached when nothing is left", () => {
    expect(goalEta(40000, undefined, 5000, now)).toEqual({ kind: "never" });
    expect(goalEta(0, 10000, 5000, now)).toEqual({ kind: "reached" });
  });

  it("gives no date beyond a century, and no infinity", () => {
    expect(goalEta(10_000_000_000, 1, 1, now)).toMatchObject({ date: null, dateWith: null });
  });

  it("words delays in days, then weeks", () => {
    expect(formatDelay(1)).toBe("1 day");
    expect(formatDelay(13)).toBe("13 days");
    expect(formatDelay(15)).toBe("2 weeks");
    expect(formatDelay(40000)).toBe("over 100 years");
  });

  it("gives the delay against a skip's own goal, not the selected one", () => {
    const both = set(set(settings, trip), { ...bike, monthlyText: "10" });
    const picked = withSelectedGoal(both, "USD", "b");
    if (!picked.ok) throw new Error(picked.error);
    const lookup = delayLookup(picked.value, []);
    expect(lookup("USD", 5000)?.goal).toBe("Bike");
    expect(lookup("USD", 5000, "a")?.goal).toBe("Trip");
    expect(lookup("USD", 5000, "gone")).toBeNull();
  });

  it("gives the delay for a price against the selected goal", () => {
    expect(delayText(two, [], "USD", 5000)).toEqual({ goal: "Trip", delay: "2 weeks" });
    expect(delayText(two, [], "EUR", 5000)).toBeNull();
    // No monthly amount means there is no delay to give.
    expect(delayText(set(settings, bike), [], "USD", 5000)).toBeNull();
    const done = { ...decide(two), priceMinor: 60000 };
    expect(delayText(two, [done], "USD", 5000)).toBeNull();
  });
});
