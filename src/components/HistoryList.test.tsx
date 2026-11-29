import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/lib/result";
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
    render(<HistoryList decisions={[]} tags={tags} onDelete={() => ok(undefined)} />);
    expect(screen.getByText(/no decisions yet/i)).toBeInTheDocument();
  });

  it("shows title, tag, price, hours and outcome", () => {
    render(<HistoryList decisions={[base]} tags={tags} onDelete={() => ok(undefined)} />);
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
        onDelete={() => ok(undefined)}
      />,
    );
    expect(screen.getByText(/skipped/i)).toBeInTheDocument();
  });

  it("lists the newest decision first without mutating the input", () => {
    const older = { ...base, id: "old", title: "Older", createdAt: new Date(2026, 5, 1).toISOString() };
    const newer = { ...base, id: "new", title: "Newer", createdAt: new Date(2026, 5, 20).toISOString() };
    const input = [older, newer];
    render(<HistoryList decisions={input} tags={tags} onDelete={() => ok(undefined)} />);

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
        onDelete={() => ok(undefined)}
      />,
    );
    expect(screen.getByText(/untagged/i)).toBeInTheDocument();
  });

  describe("deleting", () => {
    const setup = (onDelete = vi.fn((): Result<void> => ok(undefined))) => {
      const user = userEvent.setup();
      render(<HistoryList decisions={[base]} tags={tags} onDelete={onDelete} />);
      return { user, onDelete };
    };

    it("asks for confirmation before deleting anything", async () => {
      const { user, onDelete } = setup();

      await user.click(screen.getByRole("button", { name: /delete lunch/i }));

      expect(onDelete).not.toHaveBeenCalled();
      expect(screen.getByRole("group", { name: /confirm deleting lunch/i })).toBeInTheDocument();
    });

    it("puts focus on Cancel so a stray Enter cannot delete", async () => {
      const { user } = setup();
      await user.click(screen.getByRole("button", { name: /delete lunch/i }));
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    });

    it("tells assistive tech the delete button controls an open question", async () => {
      const { user } = setup();
      const trigger = screen.getByRole("button", { name: /delete lunch/i });
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      await user.click(trigger);
      expect(trigger).toHaveAttribute("aria-expanded", "true");
    });

    it("cancels with the button and returns focus to Delete", async () => {
      const { user, onDelete } = setup();
      await user.click(screen.getByRole("button", { name: /delete lunch/i }));

      await user.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onDelete).not.toHaveBeenCalled();
      expect(screen.queryByRole("group", { name: /confirm deleting/i })).toBeNull();
      expect(screen.getByRole("button", { name: /delete lunch/i })).toHaveFocus();
    });

    it("cancels with Escape", async () => {
      const { user, onDelete } = setup();
      await user.click(screen.getByRole("button", { name: /delete lunch/i }));

      await user.keyboard("{Escape}");

      expect(onDelete).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: /delete lunch/i })).toHaveFocus();
    });

    it("deletes after confirming, announces it and keeps focus in the list", async () => {
      const { user, onDelete } = setup();
      await user.click(screen.getByRole("button", { name: /delete lunch/i }));

      await user.click(screen.getByRole("button", { name: "Yes, delete" }));

      expect(onDelete).toHaveBeenCalledWith("d1");
      expect(screen.getByRole("status")).toHaveTextContent("Deleted “Lunch”.");
      expect(screen.getByRole("group", { name: "Decision history" })).toHaveFocus();
    });

    it("says nothing and keeps the row when the delete fails", async () => {
      const onDelete = vi.fn((): Result<void> => fail("Browser storage is full."));
      const { user } = setup(onDelete);
      await user.click(screen.getByRole("button", { name: /delete lunch/i }));

      await user.click(screen.getByRole("button", { name: "Yes, delete" }));

      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      expect(screen.getByRole("button", { name: /delete lunch/i })).toHaveFocus();
    });
  });

  it("keeps the announcement region when the last decision is gone", () => {
    render(<HistoryList decisions={[]} tags={tags} onDelete={() => ok(undefined)} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("lets long titles wrap instead of cutting them off", () => {
    render(<HistoryList decisions={[base]} tags={tags} onDelete={() => ok(undefined)} />);
    expect(screen.getByText("Lunch").className).not.toMatch(/truncate/);
  });
});
