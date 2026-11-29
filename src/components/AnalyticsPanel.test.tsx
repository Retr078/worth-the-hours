import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Decision, Tag } from "@/lib/types";
import { AnalyticsPanel } from "./AnalyticsPanel";

const now = new Date(2026, 5, 15, 12); // 15 June 2026

const tags: Tag[] = [
  { id: "food", name: "Food" },
  { id: "fun", name: "Entertainment" },
];

let seq = 0;
function decision(overrides: Partial<Decision>): Decision {
  seq += 1;
  return {
    id: `d${seq}`,
    title: `Item ${seq}`,
    priceMinor: 1000,
    currency: "USD",
    tagId: "food",
    outcome: "buy",
    hourlyRateAtDecisionMinor: 2000,
    hoursCost: 0.5,
    createdAt: new Date(2026, 5, 10, 12).toISOString(),
    ...overrides,
  };
}

const decisions: Decision[] = [
  decision({ title: "Lunch", priceMinor: 1250, hoursCost: 0.625, createdAt: new Date(2026, 5, 10, 12).toISOString() }),
  decision({
    title: "Headphones",
    outcome: "skip",
    priceMinor: 10000,
    hoursCost: 5,
    tagId: "fun",
    createdAt: new Date(2026, 5, 12, 12).toISOString(),
  }),
  decision({
    title: "Movie",
    priceMinor: 3000,
    hoursCost: 1.5,
    tagId: "fun",
    createdAt: new Date(2026, 5, 14, 12).toISOString(),
  }),
  decision({
    title: "Old chair",
    priceMinor: 5000,
    hoursCost: 2.5,
    createdAt: new Date(2026, 3, 2, 12).toISOString(),
  }),
  decision({
    title: "Book",
    currency: "EUR",
    priceMinor: 1500,
    hoursCost: 1,
    createdAt: new Date(2026, 5, 11, 12).toISOString(),
  }),
];

function setup(
  overrides: Partial<React.ComponentProps<typeof AnalyticsPanel>> = {},
) {
  const user = userEvent.setup();
  render(
    <AnalyticsPanel
      decisions={decisions}
      tags={tags}
      defaultCurrency="USD"
      now={now}
      {...overrides}
    />,
  );
  return { user };
}

const card = (name: string) => within(screen.getByRole("group", { name }));

describe("AnalyticsPanel summary", () => {
  it("defaults to the last 30 days in the remembered currency", () => {
    setup();
    expect(screen.getByLabelText(/^period$/i)).toHaveValue("last30");
    expect(screen.getByLabelText(/^currency$/i)).toHaveValue("USD");

    const spent = card("Spent");
    expect(spent.getByText("$42.50")).toBeInTheDocument();
    expect(spent.getByText(/2h 8m/)).toBeInTheDocument();
    expect(spent.getByText(/2 purchases/)).toBeInTheDocument();

    const saved = card("Saved");
    expect(saved.getByText("$100.00")).toBeInTheDocument();
    expect(saved.getByText(/5h/)).toBeInTheDocument();
    expect(saved.getByText(/1 skipped/)).toBeInTheDocument();
  });

  it("never mixes currencies: the other currency's items are not in the totals", () => {
    setup();
    expect(screen.queryByText("$57.50")).not.toBeInTheDocument();
  });

  it("falls back to a currency that has data when the default has none", () => {
    setup({ defaultCurrency: "GBP", decisions: decisions.filter((d) => d.currency === "USD") });
    expect(screen.getByLabelText(/^currency$/i)).toHaveValue("USD");
  });
});

describe("AnalyticsPanel filters", () => {
  it("switches currency", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText(/^currency$/i), "EUR");

    expect(card("Spent").getByText("€15.00")).toBeInTheDocument();
    expect(card("Saved").getByText("€0.00")).toBeInTheDocument();
  });

  it("includes older decisions for all time", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText(/^period$/i), "all");
    expect(card("Spent").getByText("$92.50")).toBeInTheDocument();
  });

  it("filters by a single month that has data", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText(/^period$/i), "month");

    const month = screen.getByLabelText(/^month$/i);
    expect(within(month).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "June 2026",
      "April 2026",
    ]);

    await user.selectOptions(month, "April 2026");
    expect(card("Spent").getByText("$50.00")).toBeInTheDocument();
  });

  it("filters by a year", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText(/^period$/i), "year");
    expect(screen.getByLabelText(/^year$/i)).toHaveValue("2026");
    expect(card("Spent").getByText("$92.50")).toBeInTheDocument();
  });

  it("filters by a custom date range, both ends included", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText(/^period$/i), "custom");

    fireEvent.change(screen.getByLabelText(/^from$/i), { target: { value: "2026-04-01" } });
    fireEvent.change(screen.getByLabelText(/^to$/i), { target: { value: "2026-04-02" } });

    expect(card("Spent").getByText("$50.00")).toBeInTheDocument();
  });

  it("shows an error instead of data for a backwards custom range", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText(/^period$/i), "custom");

    fireEvent.change(screen.getByLabelText(/^from$/i), { target: { value: "2026-04-30" } });
    fireEvent.change(screen.getByLabelText(/^to$/i), { target: { value: "2026-04-01" } });

    expect(screen.getByRole("alert")).toHaveTextContent(/start date/i);
    expect(screen.queryByRole("group", { name: "Spent" })).not.toBeInTheDocument();
  });

  it("marks both dates invalid and links them to the range error", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText(/^period$/i), "custom");

    fireEvent.change(screen.getByLabelText(/^from$/i), { target: { value: "2026-04-30" } });
    fireEvent.change(screen.getByLabelText(/^to$/i), { target: { value: "2026-04-01" } });

    for (const name of [/^from$/i, /^to$/i]) {
      const input = screen.getByLabelText(name);
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(input).toHaveAccessibleDescription(/start date/i);
    }
  });

  it("does not flag the dates while they are only incomplete", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText(/^period$/i), "custom");
    fireEvent.change(screen.getByLabelText(/^from$/i), { target: { value: "2026-04-01" } });

    expect(screen.getByLabelText(/^from$/i)).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("announces how many decisions the filters match", async () => {
    const { user } = setup();
    expect(screen.getByRole("status")).toHaveTextContent(/^Showing \d+ USD decisions?\.$/);

    await user.selectOptions(screen.getByLabelText(/^period$/i), "custom");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});

describe("AnalyticsPanel highlights", () => {
  it("shows the notable facts for the filtered decisions", () => {
    setup();

    expect(card("Biggest skip").getByText("Headphones")).toBeInTheDocument();
    expect(card("Biggest skip").getByText("$100.00")).toBeInTheDocument();
    expect(card("Biggest buy").getByText("Movie")).toBeInTheDocument();
    expect(card("Top spending tag").getByText("Entertainment")).toBeInTheDocument();
    expect(card("Skip rate").getByText("70%")).toBeInTheDocument();
  });

  it("only shows the skip streak once there is a run of skips", () => {
    setup();
    expect(screen.queryByRole("group", { name: "Skip streak" })).not.toBeInTheDocument();

    const skips = [
      decision({ outcome: "skip", createdAt: new Date(2026, 5, 1, 9).toISOString() }),
      decision({ outcome: "skip", createdAt: new Date(2026, 5, 2, 9).toISOString() }),
      decision({ outcome: "skip", createdAt: new Date(2026, 5, 3, 9).toISOString() }),
    ];
    render(
      <AnalyticsPanel decisions={skips} tags={tags} defaultCurrency="USD" now={now} />,
    );
    expect(screen.getByRole("group", { name: "Skip streak" })).toHaveTextContent("3");
  });
});

describe("AnalyticsPanel data tables", () => {
  it("lists spent and saved per tag, largest spend first", () => {
    setup();
    const table = screen.getByRole("table", { name: /by tag/i, hidden: true });
    const rows = within(table).getAllByRole("row", { hidden: true });

    expect(rows[1]).toHaveTextContent("Entertainment");
    expect(rows[1]).toHaveTextContent("$100.00");
    expect(rows[1]).toHaveTextContent("$30.00");
    expect(rows[2]).toHaveTextContent("Food");
    expect(rows[2]).toHaveTextContent("$12.50");
  });

  it("lists spent and saved over time, including quiet days", () => {
    setup();
    const table = screen.getByRole("table", { name: /over time/i, hidden: true });
    const rows = within(table).getAllByRole("row", { hidden: true });

    expect(rows).toHaveLength(31); // header + 30 days
    expect(within(table).getByRole("row", { name: /Jun 10/, hidden: true })).toHaveTextContent(
      "$12.50",
    );
  });

  it("switches the charts and tables to hours of work", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("radio", { name: /hours/i }));

    const table = screen.getByRole("table", { name: /by tag/i, hidden: true });
    const row = within(table).getByRole("row", { name: /Entertainment/, hidden: true });
    expect(row).toHaveTextContent("5h");
    expect(row).toHaveTextContent("1h 30m");
  });
});

describe("AnalyticsPanel empty state", () => {
  it("explains there is nothing to show and links to logging a decision", () => {
    setup({ decisions: [] });
    expect(screen.getByText(/no usd decisions in this period/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /log a decision/i })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("group", { name: "Spent" })).not.toBeInTheDocument();
  });

  it("still lets the user change the filters", () => {
    setup({ decisions: [] });
    expect(screen.getByLabelText(/^period$/i)).toBeInTheDocument();
  });
});
