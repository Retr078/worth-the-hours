import type { Currency } from "./currency";
import { parseMoney } from "./money";
import { DEFAULT_HOURS_PER_DAY, DEFAULT_WEEKDAYS_PER_MONTH } from "./rate";
import { fail, ok, type Result } from "./result";
import { billSchema } from "./schemas";
import type { Bill, Decision, Settings } from "./types";

const TOO_MUCH =
  "Your monthly bills would take all of your pay, leaving no hourly rate. Nothing was changed.";

export const billsFor = (settings: Settings | null, currency: Currency): Bill[] =>
  (settings?.bills ?? []).filter((b) => b.currency === currency);

const totalOf = (bills: readonly Bill[]) => bills.reduce((sum, b) => sum + b.amountMinor, 0);

/** Hours worked in a month: the saved schedule, or a full-time one. */
export function monthlyHours(settings: Settings | null, currency: Currency): number {
  const source = settings?.rates[currency]?.source;
  return (
    (source?.hoursPerDay ?? DEFAULT_HOURS_PER_DAY) *
    (source?.weekdaysPerMonth ?? DEFAULT_WEEKDAYS_PER_MONTH)
  );
}

/** The bills for one currency spread over the hours worked in a month. */
export function billsPerHour(settings: Settings | null, currency: Currency): number {
  return totalOf(billsFor(settings, currency)) / monthlyHours(settings, currency);
}

/** The hourly rate left after monthly bills: what a purchase is measured against. */
export function effectiveRate(settings: Settings | null, currency: Currency): Result<number> {
  const rate = settings?.rates[currency];
  if (!rate) return fail(`Set an hourly rate for ${currency} in Settings first.`);
  const bills = billsFor(settings, currency);
  if (bills.length === 0) return ok(rate.hourlyRateMinor);

  const { source } = rate;
  const left =
    source.mode === "monthly"
      ? Math.round(
          (source.monthlyIncomeMinor - totalOf(bills)) /
            (source.hoursPerDay * source.weekdaysPerMonth),
        )
      : Math.round(rate.hourlyRateMinor - billsPerHour(settings, currency));
  return left >= 1 ? ok(left) : fail(TOO_MUCH);
}

/** Validates the bill form. */
export function buildBill(
  name: string,
  amountText: string,
  currency: Currency,
  id: string,
): Result<Bill> {
  const amount = parseMoney(amountText, currency);
  if (!amount.ok) return amount;
  const parsed = billSchema.safeParse({ id, name, amountMinor: amount.value, currency });
  return parsed.success
    ? ok(parsed.data)
    : fail(parsed.error.issues[0]?.message ?? "Invalid bill.");
}

/** New settings with the bill added, or replaced when its id is already there. */
export function upsertBill(settings: Settings, bill: Bill): Result<Settings> {
  const bills = settings.bills ?? [];
  const next = {
    ...settings,
    bills: bills.some((b) => b.id === bill.id)
      ? bills.map((b) => (b.id === bill.id ? bill : b))
      : [...bills, bill],
  };
  const rate = effectiveRate(next, bill.currency);
  return rate.ok ? ok(next) : rate;
}

export function removeBill(settings: Settings, id: string): Settings {
  return { ...settings, bills: (settings.bills ?? []).filter((b) => b.id !== id) };
}

/** Decisions made before any bills were entered, still waiting for the user's choice. */
export const beforeBills = (decisions: readonly Decision[], currency: Currency): Decision[] =>
  decisions.filter((d) => d.currency === currency && d.rateBasis !== "settled");

const settle = (decision: Decision): Decision => ({ ...decision, rateBasis: "settled" });

/**
 * The waiting decisions with today's bills taken from the rate each had at the
 * time. One whose old rate is not above the bills is left out, so it stays waiting.
 */
export function recalculate(
  decisions: readonly Decision[],
  settings: Settings,
  currency: Currency,
): Decision[] {
  const perHour = billsPerHour(settings, currency);
  return beforeBills(decisions, currency).flatMap((d) => {
    const rate = Math.round(d.hourlyRateAtDecisionMinor - perHour);
    return rate >= 1
      ? [{ ...settle(d), hourlyRateAtDecisionMinor: rate, hoursCost: d.priceMinor / rate }]
      : [];
  });
}

/** The waiting decisions with their figures unchanged and the question settled. */
export const keepRates = (decisions: readonly Decision[], currency: Currency): Decision[] =>
  beforeBills(decisions, currency).map(settle);
