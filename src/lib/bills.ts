import type { Currency } from "./currency";
import { parseMoney } from "./money";
import { payBreakdown } from "./pay";
import { DEFAULT_HOURS_PER_DAY, DEFAULT_WEEKDAYS_PER_MONTH } from "./rate";
import { fail, ok, type Result } from "./result";
import { billSchema } from "./schemas";
import type { Bill, Decision, PayDetails, RateBasis, Settings } from "./types";

const TOO_MUCH =
  "Your bills would take all of your pay, leaving no hourly rate. Nothing was changed.";

export const billsFor = (settings: Settings | null, currency: Currency): Bill[] =>
  (settings?.bills ?? []).filter((b) => b.currency === currency);

export const annualOf = (bill: Bill): number =>
  bill.period === "annual" ? bill.amountMinor : bill.amountMinor * 12;

/** A month's share of the bills; yearly ones count a twelfth. */
const totalOf = (bills: readonly Bill[]) => bills.reduce((sum, b) => sum + annualOf(b), 0) / 12;

/** The breakdown of this currency's pay details, if they are filled in and add up. */
function payFor(settings: Settings | null, currency: Currency) {
  const pay = settings?.pay?.[currency];
  const result = pay ? payBreakdown(pay) : null;
  return result?.ok ? result.value : null;
}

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

/** What is left per hour once monthly bills are paid. */
export function disposableRate(settings: Settings | null, currency: Currency): Result<number> {
  const rate = settings?.rates[currency];
  if (!rate) return fail(`Set an hourly rate for ${currency} in Settings first.`);
  const bills = billsFor(settings, currency);
  const pay = payFor(settings, currency);
  if (!pay && bills.length === 0) return ok(rate.hourlyRateMinor);

  const { source } = rate;
  const left = pay
    ? Math.round((pay.netAnnualMinor - 12 * totalOf(bills)) / pay.hoursPerYear)
    : source.mode === "monthly"
      ? Math.round(
          (source.monthlyIncomeMinor - totalOf(bills)) /
            (source.hoursPerDay * source.weekdaysPerMonth),
        )
      : Math.round(rate.hourlyRateMinor - billsPerHour(settings, currency));
  return left >= 1 ? ok(left) : fail(TOO_MUCH);
}

/** The bases there is enough information for. */
export function availableBases(settings: Settings | null, currency: Currency): RateBasis[] {
  return [
    "standard",
    ...(payFor(settings, currency) ? (["net"] as const) : []),
    ...(billsFor(settings, currency).length ? (["disposable"] as const) : []),
  ];
}

/**
 * The basis in use. Without a usable choice it is disposable when there are
 * bills, which is how the app worked before there was a choice.
 */
export function rateBasis(settings: Settings | null, currency: Currency): RateBasis {
  const available = availableBases(settings, currency);
  const chosen = settings?.basis?.[currency];
  if (chosen && available.includes(chosen)) return chosen;
  return available.includes("disposable") ? "disposable" : "standard";
}

/** The hourly rate for one basis. */
export function rateFor(
  settings: Settings | null,
  currency: Currency,
  basis: RateBasis,
): Result<number> {
  const rate = settings?.rates[currency];
  if (!rate) return fail(`Set an hourly rate for ${currency} in Settings first.`);
  if (basis === "disposable") return disposableRate(settings, currency);
  const pay = basis === "net" ? payFor(settings, currency) : null;
  return ok(pay ? pay.netHourlyMinor : rate.hourlyRateMinor);
}

/** The hourly rate a purchase is measured against. */
export function effectiveRate(settings: Settings | null, currency: Currency): Result<number> {
  return rateFor(settings, currency, rateBasis(settings, currency));
}

/** A second figure to show beside the main one, if there is a useful one. */
export function otherRate(
  settings: Settings | null,
  currency: Currency,
): { basis: RateBasis; rateMinor: number } | null {
  const available = availableBases(settings, currency);
  const basis: RateBasis =
    rateBasis(settings, currency) !== "disposable"
      ? "disposable"
      : available.includes("net")
        ? "net"
        : "standard";
  if (!available.includes(basis)) return null;
  const rate = rateFor(settings, currency, basis);
  return rate.ok ? { basis, rateMinor: rate.value } : null;
}

/** New settings measured with this basis. */
export function withBasis(
  settings: Settings,
  currency: Currency,
  basis: RateBasis,
): Result<Settings> {
  if (!availableBases(settings, currency).includes(basis)) {
    return fail(
      basis === "net" ? "Add your pay details first." : "Add your monthly bills first.",
    );
  }
  const next = { ...settings, basis: { ...settings.basis, [currency]: basis } };
  const rate = effectiveRate(next, currency);
  return rate.ok ? ok(next) : rate;
}

/** New settings with these pay details, unless they would leave no rate. */
export function withPay(
  settings: Settings,
  currency: Currency,
  pay: PayDetails,
): Result<Settings> {
  if (!settings.rates[currency]) return fail(`Save your pay for ${currency} first.`);
  const breakdown = payBreakdown(pay);
  if (!breakdown.ok) return breakdown;
  const next = { ...settings, pay: { ...settings.pay, [currency]: pay } };
  if (billsFor(next, currency).length) {
    const left = disposableRate(next, currency);
    if (!left.ok) return left;
  }
  return ok(next);
}

/** What hours at the current rate are called. */
export const hoursUnit = (basis: RateBasis): string =>
  basis === "disposable" ? "of disposable income" : "of work";

/**
 * New settings without pay details, and without a choice that relied on them.
 * Refused when that would leave no rate to measure purchases with.
 */
export function withoutPay(settings: Settings, currency: Currency): Result<Settings> {
  const pay = { ...settings.pay };
  delete pay[currency];
  const basis = { ...settings.basis };
  if (basis[currency] === "net") delete basis[currency];
  const next = { ...settings, pay, basis };
  const rate = effectiveRate(next, currency);
  return rate.ok
    ? ok(next)
    : fail("Without your pay details, your bills would take all of your pay. Nothing was changed.");
}

/** Validates the bill form. */
export function buildBill(
  name: string,
  amountText: string,
  currency: Currency,
  id: string,
  options: { period?: "monthly" | "annual"; subscription?: boolean } = {},
): Result<Bill> {
  const amount = parseMoney(amountText, currency);
  if (!amount.ok) return amount;
  const parsed = billSchema.safeParse({
    id,
    name,
    amountMinor: amount.value,
    currency,
    ...(options.period === "annual" ? { period: "annual" } : {}),
    ...(options.subscription ? { subscription: true } : {}),
  });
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
  // Checked even when another basis is in use, so disposable income stays possible.
  const rate = disposableRate(next, bill.currency);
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
