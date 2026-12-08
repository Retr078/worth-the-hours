import { describe, expect, it } from "vitest";
import { filterHistory, isFiltering, NO_FILTERS, UNTAGGED } from "./history-filter";
import type { Decision } from "./types";

const make = (id: string, over: Partial<Decision> = {}): Decision => ({
  id,
  title: id,
  priceMinor: 1000,
  currency: "USD",
  tagId: "food",
  outcome: "buy",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: 0.5,
  createdAt: "2026-06-15T12:00:00.000Z",
  ...over,
});

const all = [
  make("Lunch"),
  make("Headphones", { tagId: "fun", outcome: "skip", createdAt: "2026-06-10T12:00:00.000Z" }),
  make("Book", { currency: "EUR", tagId: "gone", createdAt: "2026-06-01T12:00:00.000Z" }),
];
const tagIds = new Set(["food", "fun"]);
const ids = (filters: Partial<typeof NO_FILTERS>, timeZone = "UTC", list = all) =>
  filterHistory(list, { ...NO_FILTERS, ...filters }, tagIds, timeZone).matches.map((d) => d.id);

describe("filterHistory", () => {
  it("returns everything, in order, with no filters", () => {
    expect(ids({})).toEqual(["Lunch", "Headphones", "Book"]);
  });

  it("searches titles ignoring case and surrounding spaces", () => {
    expect(ids({ text: "  HEAD " })).toEqual(["Headphones"]);
  });

  it("filters by tag, including decisions whose tag no longer exists", () => {
    expect(ids({ tagId: "fun" })).toEqual(["Headphones"]);
    expect(ids({ tagId: UNTAGGED })).toEqual(["Book"]);
  });

  it("filters by outcome and currency together", () => {
    expect(ids({ outcome: "buy" })).toEqual(["Lunch", "Book"]);
    expect(ids({ outcome: "buy", currency: "EUR" })).toEqual(["Book"]);
  });

  it("includes both end days of a date range", () => {
    expect(ids({ from: "2026-06-01", to: "2026-06-10" })).toEqual(["Headphones", "Book"]);
    expect(ids({ from: "2026-06-15" })).toEqual(["Lunch"]);
    expect(ids({ to: "2026-06-01" })).toEqual(["Book"]);
  });

  it("counts days in the user's time zone", () => {
    const late = [make("Late", { createdAt: "2026-06-16T02:30:00.000Z" })];
    expect(ids({ to: "2026-06-15" }, "America/New_York", late)).toEqual(["Late"]);
    expect(ids({ to: "2026-06-15" }, "UTC", late)).toEqual([]);
  });

  it("explains a backwards range and leaves the dates out", () => {
    const result = filterHistory(
      all,
      { ...NO_FILTERS, from: "2026-06-15", to: "2026-06-01", outcome: "buy" },
      tagIds,
      "UTC",
    );
    expect(result.dateError).toMatch(/on or before/);
    expect(result.matches.map((d) => d.id)).toEqual(["Lunch", "Book"]);
  });
});

describe("isFiltering", () => {
  it("is false until something is set", () => {
    expect(isFiltering(NO_FILTERS)).toBe(false);
    expect(isFiltering({ ...NO_FILTERS, text: "   " })).toBe(false);
    expect(isFiltering({ ...NO_FILTERS, outcome: "skip" })).toBe(true);
  });
});
