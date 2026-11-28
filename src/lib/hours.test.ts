import { describe, expect, it } from "vitest";
import { formatHours, hoursCost } from "./hours";

const usd = (amountMinor: number) => ({ amountMinor, currency: "USD" as const });

describe("hoursCost", () => {
  it("divides price by hourly rate", () => {
    const result = hoursCost(usd(10000), usd(2500));
    expect(result).toEqual({ ok: true, value: 4 });
  });

  it("returns fractional hours", () => {
    const result = hoursCost(usd(1000), usd(2000));
    expect(result).toEqual({ ok: true, value: 0.5 });
  });

  it("rejects a zero rate", () => {
    expect(hoursCost(usd(1000), usd(0)).ok).toBe(false);
  });

  it("rejects a negative rate", () => {
    expect(hoursCost(usd(1000), usd(-100)).ok).toBe(false);
  });

  it("rejects a non-integer rate", () => {
    expect(hoursCost(usd(1000), usd(12.5)).ok).toBe(false);
  });

  it("rejects NaN and Infinity rates", () => {
    expect(hoursCost(usd(1000), usd(Number.NaN)).ok).toBe(false);
    expect(hoursCost(usd(1000), usd(Number.POSITIVE_INFINITY)).ok).toBe(false);
  });

  it("rejects a zero or negative price", () => {
    expect(hoursCost(usd(0), usd(2500)).ok).toBe(false);
    expect(hoursCost(usd(-1), usd(2500)).ok).toBe(false);
  });

  it("rejects a non-integer price", () => {
    expect(hoursCost(usd(10.5), usd(2500)).ok).toBe(false);
  });

  it("rejects mismatched currencies instead of converting", () => {
    const result = hoursCost(
      { amountMinor: 1000, currency: "EUR" },
      usd(2500),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/currenc/i);
  });
});

describe("formatHours", () => {
  it("formats whole hours", () => {
    expect(formatHours(8)).toBe("8h");
  });

  it("formats hours and minutes", () => {
    expect(formatHours(2.5)).toBe("2h 30m");
  });

  it("formats minutes only", () => {
    expect(formatHours(0.75)).toBe("45m");
  });

  it("rounds minutes and carries into hours", () => {
    expect(formatHours(1.999)).toBe("2h");
  });

  it("rounds up to a whole hour near the boundary", () => {
    expect(formatHours(0.9999)).toBe("1h");
  });

  it("shows less than a minute for tiny values", () => {
    expect(formatHours(0.004)).toBe("<1m");
  });

  it("formats zero", () => {
    expect(formatHours(0)).toBe("0m");
  });

  it("formats large values", () => {
    expect(formatHours(1234.5)).toBe("1234h 30m");
  });

  it("returns a safe placeholder for invalid input", () => {
    expect(formatHours(Number.NaN)).toBe("—");
    expect(formatHours(-1)).toBe("—");
  });
});
