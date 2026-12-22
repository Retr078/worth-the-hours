import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Context, Decision } from "@/lib/types";
import { TriggerInsights } from "./TriggerInsights";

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
    loggedAt: "2026-06-15T12:00:00.000Z", // Monday, midday
    ...overrides,
  };
}
const many = (count: number, overrides: Partial<Decision> = {}) =>
  Array.from({ length: count }, () => entry(overrides));
const ctx = (count: number, context: Context, outcome: "buy" | "skip") =>
  many(count, { context, outcome });

describe("TriggerInsights", () => {
  it("says how many more entries unlock it, and shows no charts", () => {
    render(<TriggerInsights decisions={many(9)} timeZone="UTC" />);
    expect(screen.getByRole("heading", { name: /patterns/i })).toBeInTheDocument();
    expect(screen.getByText(/6 more entries/)).toBeInTheDocument();
    expect(screen.getByText(/15 entries/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("does not count entries without a logging time", () => {
    render(<TriggerInsights decisions={[...many(20, { loggedAt: undefined }), ...many(3)]} timeZone="UTC" />);
    expect(screen.getByText(/12 more entries/)).toBeInTheDocument();
  });

  it("shows the heatmap as a table once unlocked", () => {
    render(<TriggerInsights decisions={[...many(10), ...many(5, { outcome: "skip" })]} timeZone="UTC" />);
    const table = screen.getByRole("table", { name: /time of day and weekday/i });
    expect(within(table).getAllByRole("columnheader")).toHaveLength(8);
    expect(within(table).getAllByRole("rowheader")).toHaveLength(6);
    const midday = within(table).getByRole("row", { name: /Midday/ });
    expect(within(midday).getAllByRole("cell")[0]).toHaveTextContent("15 entries, 10 bought");
    expect(within(midday).getAllByRole("cell")[1]).toHaveTextContent("0");
  });

  it("uses the given time zone for the cells", () => {
    render(<TriggerInsights decisions={many(15)} timeZone="Asia/Tokyo" />);
    const table = screen.getByRole("table", { name: /time of day and weekday/i });
    // 12:00 UTC Monday is 21:00 Monday in Tokyo.
    const evening = within(table).getByRole("row", { name: /Evening/ });
    expect(within(evening).getAllByRole("cell")[0]).toHaveTextContent("15 entries");
  });

  it("lists skip and buy rates for contexts with enough entries only", () => {
    const decisions = [
      ...ctx(3, { mood: "bored" }, "buy"),
      ...ctx(2, { mood: "bored" }, "skip"),
      ...ctx(4, { mood: "sad" }, "buy"),
      ...many(8),
    ];
    render(<TriggerInsights decisions={decisions} timeZone="UTC" />);
    const table = screen.getByRole("table", { name: /by context/i });
    const row = within(table).getByRole("row", { name: /Bored/ });
    expect(row).toHaveTextContent("Mood");
    expect(row).toHaveTextContent("40%");
    expect(row).toHaveTextContent("60%");
    expect(within(table).queryByRole("row", { name: /Sad/ })).toBeNull();
  });

  it("says when no context has enough entries yet", () => {
    render(<TriggerInsights decisions={many(15)} timeZone="UTC" />);
    expect(screen.getByText(/no context has 5 entries yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: /by context/i })).toBeNull();
  });

  it("names the contexts that came with the most purchases", () => {
    render(
      <TriggerInsights
        decisions={[...ctx(6, { source: "ad" }, "buy"), ...ctx(5, { place: "home" }, "buy"), ...many(4)]}
        timeZone="UTC"
      />,
    );
    const list = screen.getByRole("list", { name: /most purchases/i });
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Ad");
    expect(items[0]).toHaveTextContent("6 of 6");
    expect(items[1]).toHaveTextContent("Home");
  });

  it("gives skip and buy percentages that total 100", () => {
    const decisions = [...ctx(1, { mood: "bored" }, "skip"), ...ctx(7, { mood: "bored" }, "buy"), ...many(7)];
    render(<TriggerInsights decisions={decisions} timeZone="UTC" />);
    const row = within(screen.getByRole("table", { name: /by context/i })).getByRole("row", { name: /Bored/ });
    expect(row).toHaveTextContent("13%");
    expect(row).toHaveTextContent("87%");
  });

  it("lets a keyboard user scroll the heatmap", () => {
    render(<TriggerInsights decisions={many(15)} timeZone="UTC" />);
    expect(screen.getByRole("region", { name: /time of day and weekday/i })).toHaveAttribute("tabindex", "0");
  });

  it("describes patterns rather than causes", () => {
    render(<TriggerInsights decisions={many(15)} timeZone="UTC" />);
    expect(screen.getByText(/patterns in your own entries, not causes/i)).toBeInTheDocument();
  });
});
