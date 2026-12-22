import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SavedChart, TagChart, TimeChart } from "./charts";

describe("TagChart", () => {
  const rows = [
    { name: "Entertainment", spent: 30, saved: 100 },
    { name: "Food", spent: 12.5, saved: 0 },
  ];

  it("is a labelled figure with a plain-language summary for assistive tech", () => {
    render(<TagChart rows={rows} metric="money" currency="USD" />);
    const figure = screen.getByRole("figure", { name: /spent and saved by tag/i });
    expect(within(figure).getByRole("img")).toHaveAccessibleName(
      /bar chart.*2 tags.*usd/i,
    );
  });

  it("offers the same data as a table, formatted as money", () => {
    render(<TagChart rows={rows} metric="money" currency="USD" />);
    const table = screen.getByRole("table", { name: /by tag/i, hidden: true });
    expect(within(table).getByRole("columnheader", { name: "Saved", hidden: true })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Spent", hidden: true })).toBeInTheDocument();
    expect(table).toHaveTextContent("$100.00");
    expect(table).toHaveTextContent("$12.50");
  });

  it("formats the table as hours of work for the hours metric", () => {
    render(<TagChart rows={rows} metric="hours" currency="USD" />);
    const table = screen.getByRole("table", { name: /by tag/i, hidden: true });
    // The row values are plain numbers of hours here: 12.5 hours is "12h 30m".
    expect(table).toHaveTextContent("12h 30m");
    expect(table).toHaveTextContent("100h");
  });
});

describe("TimeChart", () => {
  const rows = [
    { label: "Jun 9", spent: 0, saved: 0 },
    { label: "Jun 10", spent: 12.5, saved: 0 },
  ];

  it("is a labelled figure with a table of the same data", () => {
    render(<TimeChart rows={rows} metric="money" currency="USD" />);
    expect(screen.getByRole("figure", { name: /over time/i })).toBeInTheDocument();
    const table = screen.getByRole("table", { name: /over time/i, hidden: true });
    expect(within(table).getByRole("row", { name: /Jun 10/, hidden: true })).toHaveTextContent(
      "$12.50",
    );
  });
});

describe("SavedChart", () => {
  const rows = [
    { label: "Jun 9", saved: 10 },
    { label: "Jun 10", saved: 35.5 },
  ];

  it("is a labelled figure that describes a running total", () => {
    render(<SavedChart rows={rows} metric="money" currency="USD" />);
    const figure = screen.getByRole("figure", { name: /saved so far/i });
    expect(within(figure).getByRole("img")).toHaveAccessibleName(/line chart.*2 periods.*usd/i);
  });

  it("offers the same data as a table of money", () => {
    render(<SavedChart rows={rows} metric="money" currency="USD" />);
    const table = screen.getByRole("table", { name: /saved so far/i, hidden: true });
    expect(within(table).getByRole("row", { name: /Jun 10/, hidden: true })).toHaveTextContent("$35.50");
  });

  it("is titled in life-hours for the hours metric", () => {
    render(<SavedChart rows={rows} metric="hours" currency="USD" />);
    expect(screen.getByRole("figure", { name: /life-hours reclaimed/i })).toBeInTheDocument();
    expect(screen.getByRole("table", { hidden: true })).toHaveTextContent("35h 30m");
  });
});
