import { type Currency, minorUnitExponent } from "./currency";
import { fail, ok, type Result } from "./result";

const INVALID = "Enter a valid amount.";

/**
 * Parses user text such as "12.50", "12,50", "1,234.56" or "1.234,56"
 * into integer minor units (cents). Uses string math only, no floats.
 */
export function parseMoney(input: string, currency: Currency): Result<number> {
  const exponent = minorUnitExponent(currency);
  const text = input.trim();

  if (text.startsWith("-")) return fail("Amount must be greater than zero.");
  if (!/^(?=.*\d)[\d.,]+$/.test(text)) return fail(INVALID);

  const split = splitNumber(text, exponent);
  if (!split.ok) return split;

  const { integer, fraction } = split.value;
  const minor = Number(integer + fraction.padEnd(exponent, "0"));

  if (!Number.isSafeInteger(minor)) return fail("Amount is too large.");
  if (minor <= 0) return fail("Amount must be greater than zero.");
  return ok(minor);
}

interface NumberParts {
  integer: string;
  fraction: string;
}

function splitNumber(text: string, exponent: number): Result<NumberParts> {
  const lastDot = text.lastIndexOf(".");
  const lastComma = text.lastIndexOf(",");
  const hasDot = lastDot >= 0;
  const hasComma = lastComma >= 0;

  if (!hasDot && !hasComma) return ok({ integer: text, fraction: "" });

  let decimalSep: "." | "," | null;
  let thousandsSep: "." | ",";

  if (hasDot && hasComma) {
    decimalSep = lastDot > lastComma ? "." : ",";
    thousandsSep = decimalSep === "." ? "," : ".";
  } else {
    const sep = hasDot ? "." : ",";
    const lastIndex = hasDot ? lastDot : lastComma;
    const count = text.split(sep).length - 1;
    const digitsAfter = text.length - lastIndex - 1;
    // Repeated separator, or exactly 3 digits after one: thousands grouping.
    const isThousands = count > 1 || digitsAfter === 3 || exponent === 0;
    decimalSep = isThousands ? null : sep;
    thousandsSep = sep;
  }

  let integerPart = text;
  let fraction = "";

  if (decimalSep) {
    const parts = text.split(decimalSep);
    if (parts.length !== 2) return fail(INVALID);
    [integerPart, fraction] = parts;
    if (fraction !== "" && !/^\d+$/.test(fraction)) return fail(INVALID);
    if (fraction.length > exponent) {
      return fail("Too many decimal places for this currency.");
    }
    // ".50" means "0.50"
    if (integerPart === "") integerPart = "0";
  }

  const grouped = integerPart.includes(thousandsSep);
  if (grouped) {
    // The first group must not start with zero, so "0,500" is rejected
    // instead of silently becoming 500.
    const pattern = new RegExp(`^[1-9]\\d{0,2}(\\${thousandsSep}\\d{3})+$`);
    if (!pattern.test(integerPart)) return fail(INVALID);
  } else if (!/^\d+$/.test(integerPart)) {
    return fail(INVALID);
  }

  return ok({
    integer: integerPart.split(thousandsSep).join(""),
    fraction,
  });
}

/**
 * Writes minor units as plain text for an input field, e.g. 1250 USD -> "12.50".
 * No grouping and no symbol, so parseMoney reads it back to the same amount.
 */
export function formatMoneyInput(amountMinor: number, currency: Currency): string {
  const exponent = minorUnitExponent(currency);
  if (exponent === 0) return String(amountMinor);
  const digits = String(amountMinor).padStart(exponent + 1, "0");
  return `${digits.slice(0, -exponent)}.${digits.slice(-exponent)}`;
}

/** Formats minor units for display, e.g. 123456 USD -> "$1,234.56". */
export function formatMoney(
  amountMinor: number,
  currency: Currency,
  locale = "en-US",
): string {
  const major = amountMinor / 10 ** minorUnitExponent(currency);
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    major,
  );
}
