import { describe, expect, it } from "vitest";
import { formatMoney, formatMoneyInput, parseMoney } from "./money";

describe("formatMoneyInput", () => {
  it("writes minor units as plain editable text", () => {
    expect(formatMoneyInput(1250, "USD")).toBe("12.50");
    expect(formatMoneyInput(5, "USD")).toBe("0.05");
    expect(formatMoneyInput(123456, "USD")).toBe("1234.56");
  });

  it("uses no decimals for currencies without minor units", () => {
    expect(formatMoneyInput(1500, "JPY")).toBe("1500");
  });

  it("round-trips through parseMoney", () => {
    for (const minor of [1, 99, 100, 1250, 99999999]) {
      expect(parseMoney(formatMoneyInput(minor, "USD"), "USD")).toEqual({
        ok: true,
        value: minor,
      });
    }
  });
});

describe("parseMoney", () => {
  it("parses a whole number into minor units", () => {
    expect(parseMoney("12", "USD")).toEqual({ ok: true, value: 1200 });
  });

  it("parses a dot decimal", () => {
    expect(parseMoney("12.50", "USD")).toEqual({ ok: true, value: 1250 });
  });

  it("parses a comma decimal", () => {
    expect(parseMoney("12,50", "BRL")).toEqual({ ok: true, value: 1250 });
  });

  it("parses US-style thousands separators", () => {
    expect(parseMoney("1,234.56", "USD")).toEqual({ ok: true, value: 123456 });
  });

  it("parses European-style thousands separators", () => {
    expect(parseMoney("1.234,56", "EUR")).toEqual({ ok: true, value: 123456 });
  });

  it("treats a single separator followed by 3 digits as thousands", () => {
    expect(parseMoney("12.345", "USD")).toEqual({ ok: true, value: 1234500 });
  });

  it("trims surrounding whitespace", () => {
    expect(parseMoney("  9.99 ", "USD")).toEqual({ ok: true, value: 999 });
  });

  it("avoids floating point errors", () => {
    expect(parseMoney("0.1", "USD")).toEqual({ ok: true, value: 10 });
    expect(parseMoney("19.99", "USD")).toEqual({ ok: true, value: 1999 });
    expect(parseMoney("1.15", "USD")).toEqual({ ok: true, value: 115 });
  });

  it("respects zero-decimal currencies", () => {
    expect(parseMoney("1500", "JPY")).toEqual({ ok: true, value: 1500 });
    expect(parseMoney("1,500", "JPY")).toEqual({ ok: true, value: 1500 });
  });

  it("rejects too many decimal places", () => {
    expect(parseMoney("1.5", "JPY").ok).toBe(false);
    expect(parseMoney("1.2345", "USD").ok).toBe(false);
  });

  it("rejects a leading-zero group instead of reading it as thousands", () => {
    expect(parseMoney("0,500", "USD").ok).toBe(false);
    expect(parseMoney("0.123", "USD").ok).toBe(false);
    expect(parseMoney("000.500", "USD").ok).toBe(false);
    expect(parseMoney(".500", "USD").ok).toBe(false);
  });

  it("accepts a missing leading zero and a trailing separator", () => {
    expect(parseMoney(".50", "USD")).toEqual({ ok: true, value: 50 });
    expect(parseMoney("12.", "USD")).toEqual({ ok: true, value: 1200 });
    expect(parseMoney("1,234.", "USD")).toEqual({ ok: true, value: 123400 });
  });

  it("rejects malformed thousands grouping", () => {
    expect(parseMoney("1,234,56", "USD").ok).toBe(false);
    expect(parseMoney("12,34,567", "USD").ok).toBe(false);
  });

  it("treats a separator in JPY as thousands", () => {
    expect(parseMoney("1.500", "JPY")).toEqual({ ok: true, value: 1500 });
    expect(parseMoney("1,234.56", "JPY").ok).toBe(false);
  });

  it("accepts the largest safe amount and rejects one cent more", () => {
    expect(parseMoney("90071992547409.91", "USD")).toEqual({
      ok: true,
      value: Number.MAX_SAFE_INTEGER,
    });
    expect(parseMoney("90071992547409.92", "USD").ok).toBe(false);
  });

  it("rejects exponent notation and non-ASCII digits", () => {
    expect(parseMoney("1e3", "USD").ok).toBe(false);
    expect(parseMoney("١٢٣", "USD").ok).toBe(false);
  });

  it.each(["", "   ", "abc", "12abc", "$12", "--5", "1.2.3,4", "NaN", "Infinity"])(
    "rejects invalid input %j",
    (input) => {
      const result = parseMoney(input, "USD");
      expect(result.ok).toBe(false);
    },
  );

  it("rejects negative amounts", () => {
    expect(parseMoney("-5", "USD").ok).toBe(false);
  });

  it("rejects zero", () => {
    expect(parseMoney("0", "USD").ok).toBe(false);
    expect(parseMoney("0.00", "USD").ok).toBe(false);
  });

  it("rejects amounts too large to represent safely", () => {
    expect(parseMoney("99999999999999999999", "USD").ok).toBe(false);
  });

  it("returns a human-readable error message", () => {
    const result = parseMoney("abc", "USD");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/amount/i);
  });
});

describe("formatMoney", () => {
  it("formats USD", () => {
    expect(formatMoney(123456, "USD")).toBe("$1,234.56");
  });

  it("formats JPY without decimals", () => {
    expect(formatMoney(1500, "JPY")).toMatch(/1,500/);
    expect(formatMoney(1500, "JPY")).not.toMatch(/\./);
  });

  it("formats small amounts with leading zero", () => {
    expect(formatMoney(5, "USD")).toBe("$0.05");
  });
});
