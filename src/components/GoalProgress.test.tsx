import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Decision, Settings } from "@/lib/types";
import { GoalProgress } from "./GoalProgress";

const settings: Settings = {
  activeCurrency: "USD",
  rates: {},
  goals: {
    USD: {
      selectedId: "first",
      items: [{ id: "first", name: "Trip", targetMinor: 10000, since: "2026-01-01T00:00:00.000Z" }],
    },
  },
};
const skip: Decision = {
  id: "d",
  title: "Thing",
  priceMinor: 2900,
  currency: "USD",
  tagId: "t",
  outcome: "skip",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: 1.45,
  createdAt: "2026-06-11T12:00:00.000Z",
};

describe("GoalProgress", () => {
  it("does not lose a percent to rounding", () => {
    render(<GoalProgress settings={settings} decisions={[skip]} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "29%");
  });

  it("says when the goal is reached, without overfilling the bar", () => {
    render(<GoalProgress settings={settings} decisions={[{ ...skip, priceMinor: 12000 }]} />);
    expect(screen.getByText(/Goal reached!/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "10000");
  });
});
