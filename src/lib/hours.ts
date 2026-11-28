import { fail, ok, type Result } from "./result";
import type { Money } from "./types";

const isPositiveInteger = (n: number) => Number.isSafeInteger(n) && n > 0;

/**
 * Hours of work needed to pay for a price: price / hourly rate.
 * Both amounts must share a currency; no conversion is ever done.
 */
export function hoursCost(price: Money, hourlyRate: Money): Result<number> {
  if (price.currency !== hourlyRate.currency) {
    return fail("Price and hourly rate must use the same currency.");
  }
  if (!isPositiveInteger(hourlyRate.amountMinor)) {
    return fail("Set a valid hourly rate greater than zero.");
  }
  if (!isPositiveInteger(price.amountMinor)) {
    return fail("Enter a valid price greater than zero.");
  }
  return ok(price.amountMinor / hourlyRate.amountMinor);
}

/** Formats fractional hours as "2h 30m", "45m", "8h" or "<1m". */
export function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0) return "—";

  const totalMinutes = Math.round(hours * 60);
  if (totalMinutes === 0) return hours > 0 ? "<1m" : "0m";

  const wholeHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  const parts: string[] = [];
  if (wholeHours > 0) parts.push(`${wholeHours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  return parts.join(" ");
}
