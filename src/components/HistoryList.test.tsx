import { render, screen, within } from "@testing-library/react";
import { useState } from "react";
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
    expect(within(screen.getByRole("listitem")).getByText(/skipped/i)).toBeInTheDocument();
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
    expect(within(screen.getByRole("listitem")).getByText(/untagged/i)).toBeInTheDocument();
  });

  it("shows how a decision turned out once the user has looked back", () => {
    const answered: Decision = {
      ...base,
      outcome: "buy",
      followUp: { choice: "regret", answeredAt: "2026-06-25T00:00:00.000Z" },
    };
    render(<HistoryList decisions={[answered]} tags={tags} onDelete={() => ok(undefined)} />);
    expect(screen.getByText("Regretted")).toBeInTheDocument();
  });

  it("shows nothing extra before the user has looked back", () => {
    render(<HistoryList decisions={[base]} tags={tags} onDelete={() => ok(undefined)} />);
    expect(screen.queryByText("Regretted")).toBeNull();
    expect(screen.queryByText("Worth it")).toBeNull();
  });

  describe("editing", () => {
    const setup = (onUpdate = vi.fn((): Result<Decision> => ok(base))) => {
      const user = userEvent.setup();
      render(
        <HistoryList
          decisions={[base]}
          tags={tags}
          onDelete={() => ok(undefined)}
          onUpdate={onUpdate}
        />,
      );
      return { user, onUpdate };
    };

    it("offers no Edit button when editing is not wired up", () => {
      render(<HistoryList decisions={[base]} tags={tags} onDelete={() => ok(undefined)} />);
      expect(screen.queryByRole("button", { name: /edit lunch/i })).toBeNull();
    });

    it("opens an edit form in the row and tells assistive tech it is open", async () => {
      const { user } = setup();
      const trigger = screen.getByRole("button", { name: /edit lunch/i });
      expect(trigger).toHaveAttribute("aria-expanded", "false");

      await user.click(trigger);

      expect(trigger).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("form", { name: /edit lunch/i })).toBeInTheDocument();
      expect(screen.getByLabelText("What is it?")).toHaveFocus();
    });

    it("saves with the decision's id, announces it, and returns focus to Edit", async () => {
      // A real save hands back the edited decision, not the original.
      const { user, onUpdate } = setup(
        vi.fn((): Result<Decision> => ok({ ...base, title: "Brunch" })),
      );
      await user.click(screen.getByRole("button", { name: /edit lunch/i }));
      await user.clear(screen.getByLabelText("What is it?"));
      await user.type(screen.getByLabelText("What is it?"), "Brunch");

      await user.click(screen.getByRole("button", { name: "Save changes" }));

      expect(onUpdate).toHaveBeenCalledWith("d1", expect.objectContaining({ title: "Brunch" }));
      expect(screen.queryByRole("form", { name: /edit/i })).toBeNull();
      expect(screen.getByRole("status")).toHaveTextContent("Saved changes to “Brunch”.");
      expect(screen.getByRole("button", { name: /edit lunch/i })).toHaveFocus();
    });

    it("stays open and shows the error when saving fails", async () => {
      const onUpdate = vi.fn((): Result<Decision> => fail("Browser storage is full."));
      const { user } = setup(onUpdate);
      await user.click(screen.getByRole("button", { name: /edit lunch/i }));

      await user.click(screen.getByRole("button", { name: "Save changes" }));

      expect(screen.getByRole("form", { name: /edit lunch/i })).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("Browser storage is full.");
    });

    it("cancels with Escape and returns focus to Edit without saving", async () => {
      const { user, onUpdate } = setup();
      await user.click(screen.getByRole("button", { name: /edit lunch/i }));

      await user.keyboard("{Escape}");

      expect(onUpdate).not.toHaveBeenCalled();
      expect(screen.queryByRole("form", { name: /edit/i })).toBeNull();
      expect(screen.getByRole("button", { name: /edit lunch/i })).toHaveFocus();
    });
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

  describe("keeping the user's place after a delete", () => {
    const rows = ["Newest", "Middle", "Oldest"].map((title, i): Decision => ({
      ...base,
      id: `r${i}`,
      title,
      createdAt: new Date(2026, 5, 20 - i).toISOString(),
    }));

    function Harness({ initial }: { initial: Decision[] }) {
      const [items, setItems] = useState(initial);
      return (
        <HistoryList
          decisions={items}
          tags={tags}
          onDelete={(id) => {
            setItems((current) => current.filter((d) => d.id !== id));
            return ok(undefined);
          }}
        />
      );
    }

    const remove = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
      await user.click(screen.getByRole("button", { name: `Delete ${title}` }));
      await user.click(screen.getByRole("button", { name: "Yes, delete" }));
    };

    it("moves focus to the next row's Delete button", async () => {
      const user = userEvent.setup();
      render(<Harness initial={rows} />);
      await remove(user, "Middle");
      expect(screen.getByRole("button", { name: "Delete Oldest" })).toHaveFocus();
    });

    it("moves focus to the previous row when the last row is deleted", async () => {
      const user = userEvent.setup();
      render(<Harness initial={rows} />);
      await remove(user, "Oldest");
      expect(screen.getByRole("button", { name: "Delete Middle" })).toHaveFocus();
    });

    it("falls back to the list when nothing is left", async () => {
      const user = userEvent.setup();
      render(<Harness initial={[rows[0]]} />);
      await remove(user, "Newest");
      expect(screen.getByRole("group", { name: "Decision history" })).toHaveFocus();
    });

    it("announces a second delete with the same title again", async () => {
      const user = userEvent.setup();
      const twins = [
        { ...base, id: "t1", title: "Coffee", createdAt: new Date(2026, 5, 20).toISOString() },
        { ...base, id: "t2", title: "Coffee", createdAt: new Date(2026, 5, 19).toISOString() },
      ];
      render(<Harness initial={twins} />);

      await user.click(screen.getAllByRole("button", { name: "Delete Coffee" })[0]);
      await user.click(screen.getByRole("button", { name: "Yes, delete" }));
      const first = screen.getByText("Deleted “Coffee”.");

      await user.click(screen.getByRole("button", { name: "Delete Coffee" }));
      await user.click(screen.getByRole("button", { name: "Yes, delete" }));

      expect(screen.getByText("Deleted “Coffee”.")).not.toBe(first);
    });
  });

  it("shows dates in the chosen time zone", () => {
    // 02:30 UTC on 16 June is still 15 June in New York.
    const late = { ...base, createdAt: "2026-06-16T02:30:00.000Z" };
    const { rerender } = render(
      <HistoryList decisions={[late]} tags={tags} onDelete={() => ok(undefined)} timeZone="America/New_York" />,
    );
    expect(screen.getByText("Jun 15, 2026")).toBeInTheDocument();

    rerender(
      <HistoryList decisions={[late]} tags={tags} onDelete={() => ok(undefined)} timeZone="UTC" />,
    );
    expect(screen.getByText("Jun 16, 2026")).toBeInTheDocument();
  });
});
