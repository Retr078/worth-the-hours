export const CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "BRL",
  "CAD",
  "AUD",
  "JPY",
  "INR",
] as const;

export type Currency = (typeof CURRENCIES)[number];

/** Number of digits after the decimal point in the currency's minor unit. */
const EXPONENTS: Record<Currency, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  BRL: 2,
  CAD: 2,
  AUD: 2,
  JPY: 0,
  INR: 2,
};

export function minorUnitExponent(currency: Currency): number {
  return EXPONENTS[currency];
}

export function isCurrency(value: unknown): value is Currency {
  return (
    typeof value === "string" && (CURRENCIES as readonly string[]).includes(value)
  );
}
