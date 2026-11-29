import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Decision, Tag } from "@/lib/types";
import { HistoryList } from "./HistoryList";

const tags: Tag[] = [{ id: "t-food", name: "Food" }];

const base: Decision = {
  id: "d1",
  title: "Lunch",
  priceMinor: 1250,
  currency: "USD",
  tagId: "t-food",
  outcome: "buy",
  hourlyRateAtDecisionMinor: 2500,
  hoursCost: 0.5,
  createdAt: new Date(2026, 5, 15, 12).toISOString(),
};

describe("HistoryList", () => {
  it("shows an empty state", () => {
    render(<HistoryList decisions={[]} tags={tags} onDelete={() => {}} />);
    expect(screen.getByText(/no decisions yet/i)).toBeInTheDocument();
  });

  it("shows title, tag, price, hours and outcome", () => {
    render(<HistoryList decisions={[base]} tags={tags} onDelete={() => {}} />);
    const item = screen.getByRole("listitem");
    expect(within(item).getByText("Lunch")).toBeInTheDocument();
    expect(within(item).getByText("Food")).toBeInTheDocument();
    expect(within(item).getByText("$12.50")).toBeInTheDocument();
    expect(within(item).getByText("30m")).toBeInTheDocument();
    expect(within(item).getByText(/bought/i)).toBeInTheDocument();
  });

  it("labels skipped decisions", () => {
    render(
      <HistoryList
        decisions={[{ ...base, outcome: "skip" }]}
        tags={tags}
        onDelete={() => {}}
      />,
    );
    expect(screen.getByText(/skipped/i)).toBeInTheDocument();
  });

  it("lists the newest decision first without mutating the input", () => {
    const older = { ...base, id: "old", title: "Older", createdAt: new Date(2026, 5, 1).toISOString() };
    const newer = { ...base, id: "new", title: "Newer", createdAt: new Date(2026, 5, 20).toISOString() };
    const input = [older, newer];
    render(<HistoryList decisions={input} tags={tags} onDelete={() => {}} />);

    const titles = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(titles[0]).toContain("Newer");
    expect(titles[1]).toContain("Older");
    expect(input[0]).toBe(older);
  });

  it("falls back to a placeholder when the tag no longer exists", () => {
    render(
      <HistoryList
        decisions={[{ ...base, tagId: "gone" }]}
        tags={tags}
        onDelete={() => {}}
      />,
    );
    expect(screen.getByText(/untagged/i)).toBeInTheDocument();
  });

  it("calls onDelete with the decision id", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<HistoryList decisions={[base]} tags={tags} onDelete={onDelete} />);

    await user.click(screen.getByRole("button", { name: /delete lunch/i }));

    expect(onDelete).toHaveBeenCalledWith("d1");
  });
});
