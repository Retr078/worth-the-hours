import { type Currency, minorUnitExponent } from "./currency";

/**
 * Formats minor units as a plain editable decimal string ("12.50"), the form
 * `parseMoney` accepts. Uses string math, so no floating-point rounding.
 */
export function formatAmountInput(amountMinor: number, currency: Currency): string {
  const exponent = minorUnitExponent(currency);
  if (exponent === 0) return String(amountMinor);

  const digits = String(amountMinor).padStart(exponent + 1, "0");
  const whole = digits.slice(0, -exponent);
  const fraction = digits.slice(-exponent);
  return `${whole}.${fraction}`;
}
