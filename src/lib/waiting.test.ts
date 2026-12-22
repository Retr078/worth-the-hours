import { describe, expect, it } from "vitest";
import {
  buildWaiting,
  dueWaiting,
  parseWaitHours,
  postponeWaiting,
  timeLeftLabel,
  WAIT_CHOICES,
  type WaitingInput,
} from "./waiting";

const input: WaitingInput = { title: " Headphones ", priceMinor: 10000, currency: "USD", tagId: "t1" };
const now = new Date("2026-06-29T23:30:00.000Z");

const parked = () => {
  const built = buildWaiting(input, now, "w1", "UTC", 72);
  if (!built.ok) throw new Error(built.error);
  return built.value;
};

describe("waiting", () => {
  it("parks an item to ask again exactly 24 hours later by default", () => {
    const built = buildWaiting(input, now, "w1", "UTC");
    expect(built.ok && built.value).toEqual({
      ...input,
      title: "Headphones",
      id: "w1",
      createdAt: now.toISOString(),
      askAgainAt: "2026-06-30T23:30:00.000Z",
      askAgainOn: "2026-06-30",
    });
  });

  it.each([
    [24, "2026-06-30T23:30:00.000Z"],
    [72, "2026-07-02T23:30:00.000Z"],
    [168, "2026-07-06T23:30:00.000Z"],
  ])("waits %i hours", (hours, at) => {
    const built = buildWaiting(input, now, "w1", "UTC", hours as 24 | 72 | 168);
    expect(built.ok && built.value.askAgainAt).toBe(at);
  });

  it("rejects a wait that is not one of the choices", () => {
    expect(buildWaiting(input, now, "w1", "UTC", 5 as 24)).toEqual({
      ok: false,
      error: "Choose how long to wait.",
    });
  });

  it("offers 24 hours, 72 hours and 7 days", () => {
    expect(WAIT_CHOICES.map((c) => c.hours)).toEqual([24, 72, 168]);
  });

  it("counts the days in the user's time zone", () => {
    const built = buildWaiting(input, now, "w1", "Asia/Tokyo", 72);
    expect(built.ok && built.value.askAgainOn).toBe("2026-07-03");
    expect(built.ok && built.value.askAgainAt).toBe("2026-07-02T23:30:00.000Z");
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

  it("is due at the exact moment, not before, longest waiting first", () => {
    const item = parked();
    // Saved before timers existed: only a day, so due from the start of it.
    const older = { ...item, askAgainAt: undefined, id: "w0", createdAt: "2026-06-01T00:00:00.000Z", askAgainOn: "2026-06-04" };
    const items = [item, older];
    expect(dueWaiting(items, new Date("2026-07-02T23:29:59.000Z"), "UTC")).toEqual([older]);
    expect(dueWaiting(items, new Date("2026-07-02T23:30:00.000Z"), "UTC")).toEqual([older, item]);
    expect(items[0]).toBe(item);
  });

  it("still uses the day for an item saved without a timer", () => {
    const legacy = { ...parked(), askAgainOn: "2026-07-02", askAgainAt: undefined };
    expect(dueWaiting([legacy], new Date("2026-07-01T23:59:00.000Z"), "UTC")).toEqual([]);
    expect(dueWaiting([legacy], new Date("2026-07-02T00:00:00.000Z"), "UTC")).toEqual([legacy]);
  });

  it("can be put off again, by the chosen time, from now", () => {
    const later = new Date("2026-07-05T12:00:00.000Z");
    const again = postponeWaiting(parked(), later, "UTC", 24);
    expect(again.askAgainAt).toBe("2026-07-06T12:00:00.000Z");
    expect(again.askAgainOn).toBe("2026-07-06");
    expect(postponeWaiting(parked(), later, "UTC").askAgainAt).toBe("2026-07-06T12:00:00.000Z");
  });

  it("does not change the item it postpones", () => {
    const item = parked();
    postponeWaiting(item, now, "UTC", 24);
    expect(item.askAgainAt).toBe("2026-07-02T23:30:00.000Z");
  });

  it.each([
    ["2026-07-02T23:30:00.000Z", "2026-07-02T23:30:00.000Z", "due now"],
    ["2026-07-02T23:30:00.000Z", "2026-07-02T23:29:30.000Z", "in under a minute"],
    ["2026-07-02T23:30:00.000Z", "2026-07-02T22:00:00.000Z", "in 1h 30m"],
    ["2026-07-02T23:30:00.000Z", "2026-07-02T18:30:00.000Z", "in 5h"],
    ["2026-07-02T23:30:00.000Z", "2026-06-30T20:30:00.000Z", "in 2d 3h"],
    ["2026-07-02T23:30:00.000Z", "2026-06-25T23:30:00.000Z", "in 7d"],
  ])("labels %s seen at %s as %s", (at, seen, label) => {
    const item = { ...parked(), askAgainAt: at };
    expect(timeLeftLabel(item, new Date(seen), "UTC")).toBe(label);
  });

  it("labels an item with no timer by its day", () => {
    const legacy = { ...parked(), askAgainOn: "2026-07-02", askAgainAt: undefined };
    expect(timeLeftLabel(legacy, new Date("2026-06-30T10:00:00.000Z"), "UTC")).toBe("on Jul 2");
    expect(timeLeftLabel(legacy, new Date("2026-07-02T10:00:00.000Z"), "UTC")).toBe("due now");
  });
});

describe("waiting context", () => {
  it("keeps the context picked when the item was parked", () => {
    const built = buildWaiting({ ...input, context: { place: "store" } }, now, "w1", "UTC");
    expect(built.ok && built.value.context).toEqual({ place: "store" });
  });
});

describe("parseWaitHours", () => {
  it.each([["24", 24], ["72", 72], ["168", 168]])("reads %s", (text, hours) => {
    expect(parseWaitHours(text)).toBe(hours);
  });

  it.each(["", "5", "abc", "72.5", "-24"])("refuses %j", (text) => {
    expect(parseWaitHours(text)).toBeUndefined();
  });
});
