import { describe, expect, it } from "vitest";
import { CURRENCIES, isCurrency, minorUnitExponent } from "./currency";

describe("currency", () => {
  it("supports the expected currencies", () => {
    expect(CURRENCIES).toEqual(
      expect.arrayContaining(["USD", "EUR", "GBP", "BRL", "JPY"]),
    );
  });

  it("uses 2 minor-unit digits for most currencies", () => {
    expect(minorUnitExponent("USD")).toBe(2);
    expect(minorUnitExponent("BRL")).toBe(2);
  });

  it("uses 0 minor-unit digits for JPY", () => {
    expect(minorUnitExponent("JPY")).toBe(0);
  });

  it("recognises valid and invalid currency codes", () => {
    expect(isCurrency("USD")).toBe(true);
    expect(isCurrency("usd")).toBe(false);
    expect(isCurrency("XXX")).toBe(false);
    expect(isCurrency(42)).toBe(false);
  });
});
