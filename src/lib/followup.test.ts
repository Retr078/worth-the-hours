import { describe, expect, it } from "vitest";
import {
  applyFollowUp,
  choicesFor,
  dueFollowUps,
  FOLLOW_UP_DAYS,
  followUpLabel,
  isDueForFollowUp,
  snoozeFollowUp,
} from "./followup";
import type { Decision } from "./types";

const base: Decision = {
  id: "d1",
  title: "Headphones",
  priceMinor: 10000,
  currency: "USD",
  tagId: "t1",
  outcome: "skip",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: 5,
  createdAt: "2026-06-01T12:00:00.000Z",
};

const at = (iso: string) => new Date(iso);

describe("isDueForFollowUp", () => {
  it("waits 7 calendar days by default", () => {
    expect(FOLLOW_UP_DAYS).toBe(7);
  });

  it("is not due before the delay has passed", () => {
    expect(isDueForFollowUp(base, at("2026-06-07T23:59:00.000Z"), "UTC")).toBe(false);
  });

  it("is due on the day the delay is reached, whatever the time of day", () => {
    expect(isDueForFollowUp(base, at("2026-06-08T00:01:00.000Z"), "UTC")).toBe(true);
  });

  it("counts calendar days in the given time zone, not 24-hour blocks", () => {
    // 02:00 UTC on June 1 is still May 31 in Los Angeles, so by June 7 a full
    // 7 calendar days have passed there, but only 6 in UTC.
    const early = { ...base, createdAt: "2026-06-01T02:00:00.000Z" };
    const now = at("2026-06-07T10:00:00.000Z");
    expect(isDueForFollowUp(early, now, "America/Los_Angeles")).toBe(true);
    expect(isDueForFollowUp(early, now, "UTC")).toBe(false);
  });

  it("is never due once answered", () => {
    const answered: Decision = {
      ...base,
      followUp: { answeredAt: "2026-06-09T00:00:00.000Z", choice: "still-skipped" },
    };
    expect(isDueForFollowUp(answered, at("2026-07-01T00:00:00.000Z"), "UTC")).toBe(false);
  });

  it("honours a custom delay", () => {
    expect(isDueForFollowUp(base, at("2026-06-04T00:00:00.000Z"), "UTC", 3)).toBe(true);
  });
});

describe("dueFollowUps", () => {
  it("returns only due decisions, oldest first, without mutating the input", () => {
    const older = { ...base, id: "old", createdAt: "2026-05-01T12:00:00.000Z" };
    const fresh = { ...base, id: "fresh", createdAt: "2026-06-09T12:00:00.000Z" };
    const input = [base, fresh, older];

    const due = dueFollowUps(input, at("2026-06-10T00:00:00.000Z"), "UTC");

    expect(due.map((d) => d.id)).toEqual(["old", "d1"]);
    expect(input.map((d) => d.id)).toEqual(["d1", "fresh", "old"]);
  });

  it("returns an empty list when nothing is due", () => {
    expect(dueFollowUps([], at("2026-06-10T00:00:00.000Z"), "UTC")).toEqual([]);
  });
});

describe("choicesFor", () => {
  it("offers two answers for a skipped decision", () => {
    expect(choicesFor("skip")).toEqual(["still-skipped", "bought-anyway"]);
  });

  it("offers two answers for a bought decision", () => {
    expect(choicesFor("buy")).toEqual(["worth-it", "regret"]);
  });
});

describe("applyFollowUp", () => {
  const now = at("2026-06-10T09:30:00.000Z");

  it("records the answer and when it was given", () => {
    const result = applyFollowUp(base, "still-skipped", now);
    expect(result.ok && result.value.followUp).toEqual({
      choice: "still-skipped",
      answeredAt: "2026-06-10T09:30:00.000Z",
    });
    expect(result.ok && result.value.outcome).toBe("skip");
  });

  it("turns a skipped decision into a bought one when bought anyway", () => {
    const result = applyFollowUp(base, "bought-anyway", now);
    expect(result.ok && result.value.outcome).toBe("buy");
    expect(result.ok && result.value.followUp?.choice).toBe("bought-anyway");
  });

  it("keeps the price, hours, rate snapshot and creation date", () => {
    const result = applyFollowUp(base, "bought-anyway", now);
    expect(result.ok && result.value).toMatchObject({
      id: "d1",
      priceMinor: 10000,
      hoursCost: 5,
      hourlyRateAtDecisionMinor: 2000,
      createdAt: base.createdAt,
    });
  });

  it("records worth-it and regret without changing a bought decision", () => {
    const bought = { ...base, outcome: "buy" as const };
    const worth = applyFollowUp(bought, "worth-it", now);
    const regret = applyFollowUp(bought, "regret", now);
    expect(worth.ok && worth.value.outcome).toBe("buy");
    expect(regret.ok && regret.value.followUp?.choice).toBe("regret");
  });

  it("rejects an answer that does not fit the decision", () => {
    expect(applyFollowUp(base, "worth-it", now).ok).toBe(false);
    expect(applyFollowUp({ ...base, outcome: "buy" }, "still-skipped", now).ok).toBe(false);
  });

  it("refuses to answer twice", () => {
    const once = applyFollowUp(base, "still-skipped", now);
    expect(once.ok && applyFollowUp(once.value, "bought-anyway", now).ok).toBe(false);
  });

  it("does not mutate the original", () => {
    applyFollowUp(base, "bought-anyway", now);
    expect(base.outcome).toBe("skip");
    expect(base.followUp).toBeUndefined();
  });
});

describe("followUpLabel", () => {
  const answered = (choice: NonNullable<Decision["followUp"]>["choice"]): Decision => ({
    ...base,
    followUp: { choice, answeredAt: "2026-06-10T00:00:00.000Z" },
  });

  it("is null before any answer", () => {
    expect(followUpLabel(base)).toBeNull();
  });

  it("describes each answer in plain words", () => {
    expect(followUpLabel(answered("still-skipped"))).toBe("Still glad you skipped it");
    expect(followUpLabel(answered("bought-anyway"))).toBe("Skipped at first, then bought it");
    expect(followUpLabel(answered("worth-it"))).toBe("Worth it");
    expect(followUpLabel(answered("regret"))).toBe("Regretted");
  });
});

describe("snoozeFollowUp", () => {
  const made = {
    id: "s1",
    title: "Lamp",
    priceMinor: 3000,
    currency: "USD" as const,
    tagId: "t1",
    outcome: "buy" as const,
    hourlyRateAtDecisionMinor: 2000,
    hoursCost: 1.5,
    createdAt: "2026-06-01T12:00:00.000Z",
  };
  const now = new Date("2026-06-10T12:00:00.000Z");

  it("stops asking for 3 days, then asks again", () => {
    const snoozed = snoozeFollowUp(made, now, "UTC");
    if (!snoozed.ok) throw new Error(snoozed.error);
    expect(snoozed.value.askAgainOn).toBe("2026-06-13");
    expect(isDueForFollowUp(snoozed.value, new Date("2026-06-12T23:00:00.000Z"), "UTC")).toBe(false);
    expect(isDueForFollowUp(snoozed.value, new Date("2026-06-13T00:00:00.000Z"), "UTC")).toBe(true);
  });

  it("forgets the snooze once answered", () => {
    const answered = applyFollowUp({ ...made, askAgainOn: "2026-06-13" }, "regret", now);
    expect(answered.ok && answered.value.askAgainOn).toBeUndefined();
  });

  it("refuses a decision that was already answered", () => {
    const answered = { ...made, followUp: { choice: "regret" as const, answeredAt: now.toISOString() } };
    expect(snoozeFollowUp(answered, now, "UTC").ok).toBe(false);
  });
});
