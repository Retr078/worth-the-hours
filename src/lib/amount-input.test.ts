import { describe, expect, it } from "vitest";
import { formatAmountInput } from "./amount-input";
import { parseMoney } from "./money";

describe("formatAmountInput", () => {
  it("formats minor units as a plain editable decimal string", () => {
    expect(formatAmountInput(1250, "USD")).toBe("12.50");
    expect(formatAmountInput(5, "USD")).toBe("0.05");
    expect(formatAmountInput(100000, "USD")).toBe("1000.00");
  });

  it("uses no decimals for zero-decimal currencies", () => {
    expect(formatAmountInput(1500, "JPY")).toBe("1500");
  });

  it("round-trips through parseMoney", () => {
    const text = formatAmountInput(123456, "EUR");
    const parsed = parseMoney(text, "EUR");
    expect(parsed.ok && parsed.value).toBe(123456);
  });
});
