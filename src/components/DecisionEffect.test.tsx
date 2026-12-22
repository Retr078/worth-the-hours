import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DecisionEffect, EFFECT_MS } from "./DecisionEffect";

const blocks = (node: HTMLElement) => node.querySelectorAll("[data-block]");

describe("DecisionEffect", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("banks one block for each hour into the goal", () => {
    const { container } = render(
      <DecisionEffect effect={{ kind: "skip", hours: 5.5, goal: { name: "Japan", from: 0.2, to: 0.3 } }} onDone={vi.fn()} />,
    );
    expect(blocks(container)).toHaveLength(6);
    expect(container).toHaveTextContent("Japan");
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("punches a hole in every block for a purchase", () => {
    const { container } = render(<DecisionEffect effect={{ kind: "buy", hours: 3 }} onDone={vi.fn()} />);
    expect(container.querySelectorAll("[data-hole]")).toHaveLength(3);
  });

  it("caps the blocks and says how many more there are", () => {
    const { container } = render(<DecisionEffect effect={{ kind: "buy", hours: 40 }} onDone={vi.fn()} />);
    expect(blocks(container)).toHaveLength(10);
    expect(container).toHaveTextContent("+30");
  });

  it("counts down from the chosen wait", () => {
    const { container } = render(
      <DecisionEffect effect={{ kind: "wait", hours: 6, waitHours: 24 }} onDone={vi.fn()} />,
    );
    expect(container).toHaveTextContent("24:00:00");
    act(() => vi.advanceTimersByTime(1000));
    expect(container).toHaveTextContent("23:59:59");
  });

  it("asks to be removed when it has played", () => {
    const onDone = vi.fn();
    render(<DecisionEffect effect={{ kind: "buy", hours: 1 }} onDone={onDone} />);
    act(() => vi.advanceTimersByTime(EFFECT_MS));
    expect(onDone).toHaveBeenCalledOnce();
  });
});
