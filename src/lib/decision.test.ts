import { describe, expect, it } from "vitest";
import { buildDecision, rebuildDecision } from "./decision";
import type { Decision, Settings } from "./types";

const settings: Settings = {
  activeCurrency: "USD",
  rates: {
    USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } },
    JPY: { hourlyRateMinor: 1500, source: { mode: "hourly" } },
  },
};

const now = new Date("2026-06-15T12:00:00.000Z");

const input = {
  title: "  Headphones ",
  priceMinor: 10000,
  currency: "USD" as const,
  tagId: "t1",
  outcome: "buy" as const,
};

describe("buildDecision", () => {
  it("builds a decision with hours cost, rate snapshot, id and timestamp", () => {
    const result = buildDecision(input, settings, now, "id-1");
    expect(result).toEqual({
      ok: true,
      value: {
        id: "id-1",
        title: "Headphones",
        priceMinor: 10000,
        currency: "USD",
        tagId: "t1",
        outcome: "buy",
        hourlyRateAtDecisionMinor: 2000,
        hoursCost: 5,
        createdAt: "2026-06-15T12:00:00.000Z",
      },
    });
  });

  it("uses the rate of the decision's own currency", () => {
    const result = buildDecision(
      { ...input, currency: "JPY", priceMinor: 3000 },
      settings,
      now,
      "id-2",
    );
    expect(result.ok && result.value.hoursCost).toBe(2);
    expect(result.ok && result.value.hourlyRateAtDecisionMinor).toBe(1500);
  });

  it("records skip decisions the same way", () => {
    const result = buildDecision({ ...input, outcome: "skip" }, settings, now, "id-3");
    expect(result.ok && result.value.outcome).toBe("skip");
  });

  it("fails when no rate is set for the currency", () => {
    const result = buildDecision({ ...input, currency: "EUR" }, settings, now, "id-4");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/EUR/);
  });

  it("fails when settings are missing", () => {
    expect(buildDecision(input, null, now, "id-5").ok).toBe(false);
  });

  it("fails on an empty title", () => {
    expect(buildDecision({ ...input, title: "   " }, settings, now, "id-6").ok).toBe(false);
  });

  it("fails on a zero or negative price", () => {
    expect(buildDecision({ ...input, priceMinor: 0 }, settings, now, "id-7").ok).toBe(false);
    expect(buildDecision({ ...input, priceMinor: -1 }, settings, now, "id-8").ok).toBe(false);
  });

  it("fails when no tag is chosen", () => {
    expect(buildDecision({ ...input, tagId: "" }, settings, now, "id-9").ok).toBe(false);
  });
});

describe("rebuildDecision", () => {
  // Saved when the USD rate was $10/h; the rate has since moved to $20/h.
  const existing: Decision = {
    id: "d1",
    title: "Headphones",
    priceMinor: 10000,
    currency: "USD",
    tagId: "t1",
    outcome: "skip",
    hourlyRateAtDecisionMinor: 1000,
    hoursCost: 10,
    createdAt: "2026-01-02T08:00:00.000Z",
  };

  it("keeps the id and creation time", () => {
    const result = rebuildDecision(existing, { ...input, title: "Cans" }, settings);
    expect(result.ok && result.value.id).toBe("d1");
    expect(result.ok && result.value.createdAt).toBe("2026-01-02T08:00:00.000Z");
    expect(result.ok && result.value.title).toBe("Cans");
  });

  it("keeps the original rate snapshot when the currency is unchanged", () => {
    const result = rebuildDecision(existing, { ...input, priceMinor: 5000 }, settings);
    expect(result.ok && result.value.hourlyRateAtDecisionMinor).toBe(1000);
    expect(result.ok && result.value.hoursCost).toBe(5);
  });

  it("works without current settings when the currency is unchanged", () => {
    const result = rebuildDecision(existing, { ...input, priceMinor: 2000 }, null);
    expect(result.ok && result.value.hoursCost).toBe(2);
  });

  it("snapshots the current rate when the currency changes", () => {
    const result = rebuildDecision(
      existing,
      { ...input, currency: "JPY", priceMinor: 3000 },
      settings,
    );
    expect(result.ok && result.value.currency).toBe("JPY");
    expect(result.ok && result.value.hourlyRateAtDecisionMinor).toBe(1500);
    expect(result.ok && result.value.hoursCost).toBe(2);
  });

  it("fails when the new currency has no rate", () => {
    const result = rebuildDecision(existing, { ...input, currency: "EUR" }, settings);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/EUR/);
  });

  it("can flip the outcome", () => {
    const result = rebuildDecision(existing, { ...input, outcome: "buy" }, settings);
    expect(result.ok && result.value.outcome).toBe("buy");
  });

  describe("with a recorded follow-up", () => {
    const followed: Decision = {
      ...existing,
      outcome: "buy",
      followUp: { choice: "regret", answeredAt: "2026-02-01T00:00:00.000Z" },
    };

    it("keeps the follow-up when the outcome stays the same", () => {
      const result = rebuildDecision(followed, { ...input, outcome: "buy" }, settings);
      expect(result.ok && result.value.followUp?.choice).toBe("regret");
    });

    it("clears the follow-up when the outcome changes, so the two never disagree", () => {
      const result = rebuildDecision(followed, { ...input, outcome: "skip" }, settings);
      expect(result.ok && result.value.followUp).toBeUndefined();
    });
  });

  it("rejects invalid input", () => {
    expect(rebuildDecision(existing, { ...input, title: " " }, settings).ok).toBe(false);
    expect(rebuildDecision(existing, { ...input, priceMinor: 0 }, settings).ok).toBe(false);
    expect(rebuildDecision(existing, { ...input, tagId: "" }, settings).ok).toBe(false);
  });
});
