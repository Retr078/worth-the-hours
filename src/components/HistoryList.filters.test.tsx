import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { ok } from "@/lib/result";
import type { Decision, Tag } from "@/lib/types";
import { HistoryList } from "./HistoryList";

const tags: Tag[] = [
  { id: "t-food", name: "Food" },
  { id: "t-fun", name: "Fun" },
];

const make = (id: string, day: number, over: Partial<Decision> = {}): Decision => ({
  id,
  title: id,
  priceMinor: 1000,
  currency: "USD",
  tagId: "t-food",
  outcome: "buy",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: 0.5,
  createdAt: `2026-06-${String(day).padStart(2, "0")}T12:00:00.000Z`,
  ...over,
});

const rows = [
  make("Lunch", 20),
  make("Cinema", 19, { tagId: "t-fun", outcome: "skip" }),
  make("Lunch box", 18),
];

function Harness({ initial = rows }: { initial?: Decision[] }) {
  const [items, setItems] = useState(initial);
  return (
    <HistoryList
      decisions={items}
      tags={tags}
      timeZone="UTC"
      onDelete={(id) => {
        setItems((current) => current.filter((d) => d.id !== id));
        return ok(undefined);
      }}
      onUpdate={(id, input) => {
        const next = { ...items.find((d) => d.id === id)!, title: input.title };
        setItems((current) => current.map((d) => (d.id === id ? next : d)));
        return ok(next);
      }}
    />
  );
}

const search = () => screen.getByRole("searchbox", { name: "Search by title" });
const shown = () =>
  screen.queryAllByRole("listitem").map((li) => li.querySelector("p")?.textContent);

describe("searching History", () => {
  it("offers no search before there is anything to search", () => {
    render(<Harness initial={[]} />);
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("narrows the list and says how many match", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(search(), "lunch");
    expect(shown()).toEqual(["Lunch", "Lunch box"]);
    expect(screen.getByText("Showing 2 of 3 decisions.")).toBeInTheDocument();
  });

  it("filters by tag and outcome", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.selectOptions(screen.getByLabelText("Filter by tag"), "Fun");
    await user.selectOptions(screen.getByLabelText("Filter by outcome"), "Skipped");
    expect(shown()).toEqual(["Cinema"]);
  });

  it("offers a currency filter only when there is more than one", () => {
    const { unmount } = render(<Harness />);
    expect(screen.queryByLabelText("Filter by currency")).toBeNull();
    unmount();
    render(<Harness initial={[...rows, make("Book", 1, { currency: "EUR" })]} />);
    expect(screen.getByLabelText("Filter by currency")).toBeInTheDocument();
  });

  it("links a backwards date range to both date fields", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText("From"), "2026-06-20");
    await user.type(screen.getByLabelText("To"), "2026-06-18");
    expect(screen.getByRole("alert")).toHaveTextContent(/on or before/);
    expect(screen.getByLabelText("From")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("To")).toHaveAccessibleDescription(/on or before/);
  });

  it("says when nothing matches, and clearing brings everything back", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(search(), "zzz");
    expect(screen.getByText("No decisions match these filters.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(shown()).toHaveLength(3);
    expect(search()).toHaveValue("");
    expect(search()).toHaveFocus();
  });

  it("moves focus to the next matching row after a delete", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(search(), "lunch");
    await user.click(screen.getByRole("button", { name: "Delete Lunch" }));
    await user.click(screen.getByRole("button", { name: "Yes, delete" }));
    expect(screen.getByRole("button", { name: "Delete Lunch box" })).toHaveFocus();
  });

  it("keeps a row that is being edited while the search changes", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Edit Cinema" }));
    await user.type(search(), "lunch");
    expect(screen.getByRole("form", { name: /edit cinema/i })).toBeInTheDocument();
  });

  it("focuses the list when cancelling a delete lets the row be filtered out", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Delete Cinema" }));
    await user.type(search(), "lunch");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("group", { name: "Decision history" })).toHaveFocus();
  });

  it("counts a row kept open for editing", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Edit Cinema" }));
    await user.type(search(), "zzz");
    expect(screen.getByText("Showing 1 of 3 decisions.")).toBeInTheDocument();
  });

  it("does not bring back a filter after its option has gone", async () => {
    const user = userEvent.setup();
    const euro = make("Book", 1, { currency: "EUR" });
    const view = (decisions: Decision[]) => (
      <HistoryList decisions={decisions} tags={tags} onDelete={() => ok(undefined)} />
    );
    const { rerender } = render(view([...rows, euro]));
    await user.selectOptions(screen.getByLabelText("Filter by currency"), "EUR");
    rerender(view(rows));
    rerender(view([...rows, euro]));
    expect(shown()).toHaveLength(4);
  });

  it("focuses the list when a saved edit no longer matches", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(search(), "cinema");
    await user.click(screen.getByRole("button", { name: "Edit Cinema" }));
    await user.clear(screen.getByLabelText("What is it?"));
    await user.type(screen.getByLabelText("What is it?"), "Theatre");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(shown()).toEqual([]);
    expect(screen.getByRole("group", { name: "Decision history" })).toHaveFocus();
  });
});
