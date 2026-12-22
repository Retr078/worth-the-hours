import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Settings } from "@/lib/types";
import { GoalImpact } from "./GoalImpact";

const goal = { id: "a", name: "Trip", targetMinor: 40000, since: "2026-01-01T00:00:00.000Z" };
const settingsWith = (monthlyMinor?: number, targetMinor = 40000): Settings => ({
  activeCurrency: "USD",
  rates: {},
  profile: { name: "Sam", timeZone: "UTC" },
  goals: { USD: { selectedId: "a", items: [{ ...goal, targetMinor, monthlyMinor }] } },
});
const show = (settings: Settings) =>
  render(
    <GoalImpact settings={settings} decisions={[]} currency="USD" priceMinor={5000} />,
  );

describe("GoalImpact", () => {
  it("compares the date with and without the purchase", () => {
    const { container } = show(settingsWith(10000));
    expect(screen.getByText("See the full picture")).toBeInTheDocument();
    expect(container).toHaveTextContent(
      /Trip: \w{3} \d{1,2}, \d{4} → \w{3} \d{1,2}, \d{4} if you buy this \(2 weeks later\)/,
    );
  });

  it("says never without a monthly amount", () => {
    const { container } = show(settingsWith());
    expect(container).toHaveTextContent("Trip: never, with nothing saved each month.");
  });

  it("shows nothing without a goal", () => {
    const { container } = show({ activeCurrency: "USD", rates: {} });
    expect(container).toBeEmptyDOMElement();
  });
});
