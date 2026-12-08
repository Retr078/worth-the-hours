import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/lib/result";
import type { Decision } from "@/lib/types";
import { FollowUpCard } from "./FollowUpCard";

const skipped: Decision = {
  id: "d1",
  title: "Headphones",
  priceMinor: 10000,
  currency: "USD",
  tagId: "t1",
  outcome: "skip",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: 5,
  createdAt: "2026-06-01T12:00:00.000Z",
};
const bought: Decision = { ...skipped, id: "d2", title: "Lunch", outcome: "buy", priceMinor: 2000, hoursCost: 1 };

function setup(
  due: Decision[],
  onAnswer = vi.fn((): Result<Decision> =>
    ok({
      ...due[0],
      followUp: { choice: "still-skipped", answeredAt: "2026-06-10T00:00:00.000Z" },
    }),
  ),
) {
  const user = userEvent.setup();
  const onLater = vi.fn((): Result<Decision> => ok(due[0]));
  render(<FollowUpCard due={due} onAnswer={onAnswer} onLater={onLater} />);
  return { user, onAnswer, onLater };
}

describe("FollowUpCard", () => {
  it("shows nothing to answer when no decision is due", () => {
    setup([]);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("asks a skipped decision whether the user is still glad, with what it would have cost", () => {
    setup([skipped]);
    expect(screen.getByRole("heading", { name: /looking back/i })).toBeInTheDocument();
    expect(screen.getByText(/Headphones/)).toBeInTheDocument();
    expect(screen.getByText(/\$100\.00/)).toBeInTheDocument();
    expect(screen.getByText(/5h/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Still glad I skipped it" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "I bought it anyway" })).toBeInTheDocument();
  });

  it("asks a bought decision whether it was worth it", () => {
    setup([bought]);
    expect(screen.getByRole("button", { name: "It was worth it" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "I regret it" })).toBeInTheDocument();
  });

  it("shows the oldest due decision first and says how many are waiting", () => {
    setup([skipped, bought]);
    expect(screen.getByText(/1 of 2/)).toBeInTheDocument();
    expect(screen.getByText(/Headphones/)).toBeInTheDocument();
    expect(screen.queryByText(/Lunch/)).toBeNull();
  });

  it("sends the answer for that decision", async () => {
    const { user, onAnswer } = setup([skipped]);
    await user.click(screen.getByRole("button", { name: "I bought it anyway" }));
    expect(onAnswer).toHaveBeenCalledWith("d1", "bought-anyway");
  });

  it("announces the saved answer and keeps the announcement after the card empties", async () => {
    const { user } = setup([skipped]);
    await user.click(screen.getByRole("button", { name: "Still glad I skipped it" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Saved your answer for “Headphones”: Still glad you skipped it.",
    );
  });

  it("can be put off, and says when it will ask again", async () => {
    const { user, onLater, onAnswer } = setup([skipped]);
    await user.click(screen.getByRole("button", { name: "Ask me later" }));
    expect(onLater).toHaveBeenCalledWith("d1");
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("again in 3 days");
  });

  it("shows the error and keeps the question when saving fails", async () => {
    const onAnswer = vi.fn((): Result<Decision> => fail("Browser storage is full."));
    const { user } = setup([skipped], onAnswer);
    await user.click(screen.getByRole("button", { name: "Still glad I skipped it" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Browser storage is full.");
    expect(screen.getByRole("button", { name: "Still glad I skipped it" })).toBeInTheDocument();
  });
});
