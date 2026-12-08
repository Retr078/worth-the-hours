import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/lib/result";
import type { Decision, Settings, WaitingItem } from "@/lib/types";
import { WaitingPanel } from "./WaitingPanel";

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
};
const lamp: WaitingItem = {
  id: "w1",
  title: "Lamp",
  priceMinor: 10000,
  currency: "USD",
  tagId: "t1",
  createdAt: "2026-06-01T12:00:00.000Z",
  askAgainOn: "2026-06-04",
};
const desk: WaitingItem = { ...lamp, id: "w2", title: "Desk", askAgainOn: "2026-06-20" };

function setup(items = [lamp, desk], due = [lamp]) {
  const onDecide = vi.fn((): Result<Decision> => ok({} as Decision));
  const onPostpone = vi.fn((): Result<WaitingItem> => ok(lamp));
  const onRemove = vi.fn((): Result<void> => ok(undefined));
  const view = render(
    <WaitingPanel
      items={items}
      due={due}
      settings={settings}
      onDecide={onDecide}
      onPostpone={onPostpone}
      onRemove={onRemove}
    />,
  );
  return { user: userEvent.setup(), onDecide, onPostpone, onRemove, ...view };
}

describe("WaitingPanel", () => {
  it("shows nothing when nothing is waiting", () => {
    setup([], []);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("asks about the due item with its cost, and lists the others", () => {
    setup();
    expect(screen.getByRole("heading", { name: /still thinking/i })).toBeInTheDocument();
    expect(screen.getByText(/\$100\.00, 5h of work\)/)).toBeInTheDocument();
    expect(screen.getByText("Waiting list (1)")).toBeInTheDocument();
    expect(screen.getByText(/Asking on Jun 20/)).toBeInTheDocument();
  });

  it("buys, skips or waits longer", async () => {
    const { user, onDecide, onPostpone } = setup();
    await user.click(screen.getByRole("button", { name: "Buy it" }));
    await user.click(screen.getByRole("button", { name: "Skip it" }));
    await user.click(screen.getByRole("button", { name: "Wait 3 more days" }));
    expect(onDecide.mock.calls).toEqual([["w1", "buy"], ["w1", "skip"]]);
    expect(onPostpone).toHaveBeenCalledWith("w1");
  });

  it("removes a listed item only after a second press", async () => {
    const { user, onRemove } = setup([desk], []);
    await user.click(screen.getByText("Waiting list (1)"));
    await user.click(screen.getByRole("button", { name: "Remove Desk" }));
    expect(onRemove).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm removing Desk" }));
    expect(onRemove).toHaveBeenCalledWith("w2");
  });

  it("says that removing needs a second press", async () => {
    const { user } = setup([desk], []);
    await user.click(screen.getByText("Waiting list (1)"));
    await user.click(screen.getByRole("button", { name: "Remove Desk" }));
    expect(screen.getByRole("status")).toHaveTextContent("Press again to remove “Desk”.");
  });

  it("ignores the second click of a double-click, so the next item is not settled unseen", async () => {
    const { user, onDecide } = setup([lamp, desk], [lamp]);
    await user.dblClick(screen.getByRole("button", { name: "Buy it" }));
    expect(onDecide).toHaveBeenCalledTimes(1);
  });

  it("marks other overdue items as due now", () => {
    setup([lamp, desk], [lamp, desk]);
    expect(screen.getByText(/Due now/)).toBeInTheDocument();
  });

  it("shows why saving failed", async () => {
    const { user, onDecide } = setup();
    onDecide.mockReturnValue(fail("Storage is full."));
    await user.click(screen.getByRole("button", { name: "Skip it" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Storage is full.");
  });
});
