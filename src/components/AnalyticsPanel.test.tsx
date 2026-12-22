import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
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

describe("AnalyticsPanel staying current", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("falls back to the newest month when the chosen month loses its data", async () => {
    const user = userEvent.setup();
    const props = { tags, defaultCurrency: "USD" as const, now };
    const { rerender } = render(<AnalyticsPanel decisions={decisions} {...props} />);
    await user.selectOptions(screen.getByLabelText(/^period$/i), "month");
    await user.selectOptions(screen.getByLabelText(/^month$/i), "2026-3"); // April 2026

    // The April decision is gone, so April is no longer an option.
    rerender(<AnalyticsPanel decisions={decisions.filter((d) => d.title !== "Old chair")} {...props} />);

    expect(screen.getByLabelText(/^month$/i)).toHaveValue("2026-5");
    expect(screen.getByRole("group", { name: "Spent" })).toBeInTheDocument();
  });

  it("moves on to the new day when the tab regains focus after midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 23, 50));
    // Only a decision from 16 June, which "last 30 days" cannot include until then.
    const nextDay = [decision({ title: "Midnight", createdAt: new Date(2026, 5, 16, 0, 20).toISOString() })];
    render(<AnalyticsPanel decisions={nextDay} tags={tags} defaultCurrency="USD" />);
    expect(screen.getByText(/no usd decisions in this period/i)).toBeInTheDocument();

    vi.setSystemTime(new Date(2026, 5, 16, 0, 30));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    expect(screen.getByRole("group", { name: "Spent" })).toHaveTextContent("$10.00");
  });

  it("counts days in the chosen time zone", () => {
    // 02:30 UTC on 16 June is still 15 June in New York.
    const late = [decision({ title: "Late", createdAt: "2026-06-16T02:30:00.000Z" })];
    const today = new Date("2026-06-15T20:00:00.000Z");
    const { unmount } = render(
      <AnalyticsPanel decisions={late} tags={tags} defaultCurrency="USD" now={today} timeZone="America/New_York" />,
    );
    // The purchase is on 15 June in New York, which is "today" there.
    expect(screen.getByRole("group", { name: "Spent" })).toHaveTextContent("$10.00");
    unmount();

    render(<AnalyticsPanel decisions={late} tags={tags} defaultCurrency="USD" now={today} timeZone="UTC" />);
    // In UTC it happened on 16 June, after "today", so it is outside the window.
    expect(screen.getByText(/no usd decisions in this period/i)).toBeInTheDocument();
  });
});

describe("regrets", () => {
  const verdict = (choice: "regret" | "worth-it") => ({
    choice,
    answeredAt: new Date(2026, 5, 15, 9).toISOString(),
  });

  it("shows the regret rate overall and by tag", () => {
    setup({
      decisions: [
        decision({ tagId: "fun", followUp: verdict("regret") }),
        decision({ tagId: "food", followUp: verdict("worth-it") }),
        decision({ tagId: "food", followUp: verdict("worth-it") }),
      ],
    });
    const section = screen.getByRole("region", { name: "Regrets" });
    expect(section).toHaveTextContent("33%");
    expect(section).toHaveTextContent("You regret 1 of 3 purchases you looked back on.");
    const rows = within(section).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Entertainment100% (1 of 1)");
    expect(rows[1]).toHaveTextContent("Food0% (0 of 2)");
  });

  it("explains where the answers come from when there are none", () => {
    setup();
    expect(screen.getByRole("region", { name: "Regrets" })).toHaveTextContent("No answers yet");
  });
});

describe("AnalyticsPanel savings and status", () => {
  it("shows a running total of what was saved", () => {
    setup();
    expect(screen.getByRole("figure", { name: /money saved so far/i })).toBeInTheDocument();
  });

  it("counts bought, skipped and waiting for the chosen currency", () => {
    setup({
      waiting: [
        {
          id: "w1",
          title: "Lamp",
          priceMinor: 1000,
          currency: "USD",
          tagId: "food",
          createdAt: new Date(2026, 5, 14, 12).toISOString(),
          askAgainOn: "2026-06-17",
        },
        {
          id: "w2",
          title: "Desk",
          priceMinor: 1000,
          currency: "EUR",
          tagId: "food",
          createdAt: new Date(2026, 5, 14, 12).toISOString(),
          askAgainOn: "2026-06-17",
        },
      ],
    });
    const status = screen.getByRole("region", { name: /status/i });
    expect(within(status).getByText("Bought").parentElement).toHaveTextContent("2");
    expect(within(status).getByText("Skipped").parentElement).toHaveTextContent("1");
    expect(within(status).getByText("Waiting").parentElement).toHaveTextContent("1");
  });

  it("shows no waiting items when none are passed", () => {
    setup();
    const status = screen.getByRole("region", { name: /status/i });
    expect(within(status).getByText("Waiting").parentElement).toHaveTextContent("0");
  });
});

describe("AnalyticsPanel status with nothing in the period", () => {
  it("still shows what is waiting", () => {
    setup({
      decisions: [],
      waiting: [
        {
          id: "w1",
          title: "Lamp",
          priceMinor: 1000,
          currency: "USD",
          tagId: "food",
          createdAt: new Date(2026, 5, 14, 12).toISOString(),
          askAgainOn: "2026-06-17",
        },
      ],
    });
    expect(screen.getByText(/No USD decisions in this period/)).toBeInTheDocument();
    const status = screen.getByRole("region", { name: /status/i });
    expect(within(status).getByText("Waiting").parentElement).toHaveTextContent("1");
  });
});

describe("AnalyticsPanel trigger insights", () => {
  it("says what unlocks them while entries lack logging times", () => {
    setup();
    expect(screen.getByRole("heading", { name: /patterns in when you buy/i })).toBeInTheDocument();
    expect(screen.getByText(/15 more entries/)).toBeInTheDocument();
  });

  it("shows the heatmap once 15 entries have logging times", () => {
    const logged = Array.from({ length: 15 }, (_, i) =>
      decision({ title: `Logged ${i}`, loggedAt: new Date(2026, 5, 10, 12).toISOString() }),
    );
    setup({ decisions: logged, timeZone: "UTC" });
    expect(screen.getByRole("table", { name: /time of day and weekday/i })).toBeInTheDocument();
  });

  it("ignores the chosen period", () => {
    const old = Array.from({ length: 15 }, (_, i) => {
      const at = new Date(2020, 0, 10, 12).toISOString();
      return decision({ title: `Old ${i}`, createdAt: at, loggedAt: at });
    });
    setup({ decisions: old, timeZone: "UTC" });
    expect(screen.getByRole("table", { name: /time of day and weekday/i })).toBeInTheDocument();
  });

  it("is there even when the chosen period has no decisions", () => {
    setup({ decisions: [] });
    expect(screen.getByRole("heading", { name: /patterns in when you buy/i })).toBeInTheDocument();
  });

  it("keeps the patterns while a custom range is incomplete", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText(/^period$/i), "custom");
    expect(screen.getByRole("heading", { name: /patterns in when you buy/i })).toBeInTheDocument();
  });
});
