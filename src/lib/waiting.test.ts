import { describe, expect, it } from "vitest";
import { buildWaiting, dueWaiting, postponeWaiting, type WaitingInput } from "./waiting";

const input: WaitingInput = { title: " Headphones ", priceMinor: 10000, currency: "USD", tagId: "t1" };
const now = new Date("2026-06-29T23:30:00.000Z");

const parked = () => {
  const built = buildWaiting(input, now, "w1", "UTC");
  if (!built.ok) throw new Error(built.error);
  return built.value;
};

describe("waiting", () => {
  it("parks an item to ask again 3 calendar days later", () => {
    expect(parked()).toEqual({
      ...input,
      title: "Headphones",
      id: "w1",
      createdAt: now.toISOString(),
      askAgainOn: "2026-07-02",
    });
  });

  it("counts the days in the user's time zone", () => {
    const built = buildWaiting(input, now, "w1", "Asia/Tokyo");
    expect(built.ok && built.value.askAgainOn).toBe("2026-07-03");
  });

  it.each([
    [{ title: "  " }, "Title is required"],
    [{ tagId: "" }, "Choose a tag"],
  ])("rejects %o", (change, error) => {
    expect(buildWaiting({ ...input, ...change }, now, "w1", "UTC")).toEqual({ ok: false, error });
  });

  it("rejects a price of zero", () => {
    expect(buildWaiting({ ...input, priceMinor: 0 }, now, "w1", "UTC").ok).toBe(false);
  });

  it("is due from the chosen day, not before, longest waiting first", () => {
    const item = parked();
    const older = { ...item, id: "w0", createdAt: "2026-06-01T00:00:00.000Z", askAgainOn: "2026-06-04" };
    const items = [item, older];
    expect(dueWaiting(items, new Date("2026-07-01T23:59:00.000Z"), "UTC")).toEqual([older]);
    expect(dueWaiting(items, new Date("2026-07-02T00:00:00.000Z"), "UTC")).toEqual([older, item]);
    expect(items[0]).toBe(item);
  });

  it("can be put off for another 3 days", () => {
    expect(postponeWaiting(parked(), new Date("2026-07-05T12:00:00.000Z"), "UTC").askAgainOn).toBe(
      "2026-07-08",
    );
  });
});

describe("waiting context", () => {
  it("keeps the context picked when the item was parked", () => {
    const built = buildWaiting({ ...input, context: { place: "store" } }, now, "w1", "UTC");
    expect(built.ok && built.value.context).toEqual({ place: "store" });
  });
});
