import { describe, expect, it } from "vitest";
import {
  decisionInputSchema,
  decisionSchema,
  profileSchema,
  settingsSchema,
  tagSchema,
} from "./schemas";

const validInput = {
  title: "Headphones",
  priceMinor: 19900,
  currency: "USD",
  tagId: "tag-entertainment",
  outcome: "skip",
};

describe("decisionInputSchema", () => {
  it("accepts valid input", () => {
    expect(decisionInputSchema.safeParse(validInput).success).toBe(true);
  });

  it("trims the title", () => {
    const parsed = decisionInputSchema.parse({ ...validInput, title: "  Shoes  " });
    expect(parsed.title).toBe("Shoes");
  });

  it("rejects an empty or whitespace-only title", () => {
    expect(decisionInputSchema.safeParse({ ...validInput, title: "" }).success).toBe(false);
    expect(decisionInputSchema.safeParse({ ...validInput, title: "   " }).success).toBe(false);
  });

  it("rejects an overlong title", () => {
    const title = "x".repeat(121);
    expect(decisionInputSchema.safeParse({ ...validInput, title }).success).toBe(false);
  });

  it("rejects zero, negative and fractional prices", () => {
    for (const priceMinor of [0, -5, 10.5, Number.NaN]) {
      expect(decisionInputSchema.safeParse({ ...validInput, priceMinor }).success).toBe(false);
    }
  });

  it("rejects prices beyond the safe integer range", () => {
    const priceMinor = Number.MAX_SAFE_INTEGER + 1;
    expect(decisionInputSchema.safeParse({ ...validInput, priceMinor }).success).toBe(false);
  });

  it("rejects an unknown currency", () => {
    expect(decisionInputSchema.safeParse({ ...validInput, currency: "XXX" }).success).toBe(false);
  });

  it("rejects a missing tag", () => {
    expect(decisionInputSchema.safeParse({ ...validInput, tagId: "" }).success).toBe(false);
  });

  it("rejects an outcome other than buy or skip", () => {
    expect(decisionInputSchema.safeParse({ ...validInput, outcome: "maybe" }).success).toBe(false);
    expect(decisionInputSchema.safeParse({ ...validInput, outcome: "buy" }).success).toBe(true);
  });
});

describe("decisionSchema", () => {
  const stored = {
    ...validInput,
    id: "d1",
    hourlyRateAtDecisionMinor: 3000,
    hoursCost: 6.63,
    createdAt: "2026-11-28T12:00:00.000Z",
  };

  it("accepts a stored decision", () => {
    expect(decisionSchema.safeParse(stored).success).toBe(true);
  });

  it("requires a positive integer rate snapshot", () => {
    expect(decisionSchema.safeParse({ ...stored, hourlyRateAtDecisionMinor: 0 }).success).toBe(false);
    expect(decisionSchema.safeParse({ ...stored, hourlyRateAtDecisionMinor: 1.5 }).success).toBe(false);
  });

  it("requires non-negative finite hours", () => {
    expect(decisionSchema.safeParse({ ...stored, hoursCost: -1 }).success).toBe(false);
    expect(decisionSchema.safeParse({ ...stored, hoursCost: Number.POSITIVE_INFINITY }).success).toBe(false);
  });

  it("requires an ISO timestamp", () => {
    expect(decisionSchema.safeParse({ ...stored, createdAt: "yesterday" }).success).toBe(false);
  });

  it("requires an id", () => {
    expect(decisionSchema.safeParse({ ...stored, id: "" }).success).toBe(false);
  });
});

describe("tagSchema", () => {
  it("accepts and trims a tag", () => {
    const tag = tagSchema.parse({ id: "t1", name: "  Food " });
    expect(tag.name).toBe("Food");
  });

  it("rejects an empty or overlong name", () => {
    expect(tagSchema.safeParse({ id: "t1", name: " " }).success).toBe(false);
    expect(tagSchema.safeParse({ id: "t1", name: "x".repeat(41) }).success).toBe(false);
  });

  it("rejects a missing id", () => {
    expect(tagSchema.safeParse({ id: "", name: "Food" }).success).toBe(false);
  });
});

describe("settingsSchema", () => {
  it("accepts a direct hourly rate", () => {
    const result = settingsSchema.safeParse({
      activeCurrency: "USD",
      rates: { USD: { hourlyRateMinor: 3000, source: { mode: "hourly" } } },
    });
    expect(result.success).toBe(true);
  });

  it("accepts a rate derived from monthly income", () => {
    const result = settingsSchema.safeParse({
      activeCurrency: "BRL",
      rates: {
        BRL: {
          hourlyRateMinor: 3000,
          source: {
            mode: "monthly",
            monthlyIncomeMinor: 520000,
            hoursPerDay: 8,
            weekdaysPerMonth: 21.67,
          },
        },
      },
    });
    expect(result.success).toBe(true);
  });

  it("accepts settings with no rate set yet", () => {
    expect(settingsSchema.safeParse({ activeCurrency: "USD", rates: {} }).success).toBe(true);
  });

  it("rejects a non-positive hourly rate", () => {
    const result = settingsSchema.safeParse({
      activeCurrency: "USD",
      rates: { USD: { hourlyRateMinor: 0, source: { mode: "hourly" } } },
    });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown active currency", () => {
    expect(settingsSchema.safeParse({ activeCurrency: "XXX", rates: {} }).success).toBe(false);
  });

  it("rejects an unknown source mode", () => {
    const result = settingsSchema.safeParse({
      activeCurrency: "USD",
      rates: { USD: { hourlyRateMinor: 3000, source: { mode: "weekly" } } },
    });
    expect(result.success).toBe(false);
  });
});

describe("profileSchema and settings profile", () => {
  it("accepts a name and a valid time zone", () => {
    expect(profileSchema.safeParse({ name: "Sam", timeZone: "Europe/Berlin" }).success).toBe(true);
  });

  it("rejects an unknown time zone", () => {
    expect(profileSchema.safeParse({ name: "Sam", timeZone: "Nowhere/City" }).success).toBe(false);
  });

  it("keeps older saved settings without a profile valid", () => {
    expect(settingsSchema.safeParse({ activeCurrency: "USD", rates: {} }).success).toBe(true);
  });
});
