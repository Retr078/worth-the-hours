import type { Currency } from "./currency";
import { formatMoneyInput, parseMoney } from "./money";
import { fail, ok, type Result } from "./result";
import { payDetailsSchema } from "./schemas";
import type { PayDetails } from "./types";

const WEEKS_PER_YEAR = 52;

const NOTHING_LEFT =
  "Tax and work costs would leave nothing per hour. Check the figures. Nothing was changed.";

export interface PayBreakdown {
  grossHourlyMinor: number;
  netHourlyMinor: number;
  /** How much each factor takes off the gross hourly figure. */
  takes: { tax: number; costs: number; commute: number; prep: number };
  netAnnualMinor: number;
  /** Every hour work takes in a year, paid or not. */
  hoursPerYear: number;
}

/** Gross pay against what an hour of your life really earns. */
export function payBreakdown(pay: PayDetails): Result<PayBreakdown> {
  const weeksPaid = WEEKS_PER_YEAR - pay.unpaidWeeksOff;
  // There is no commuting or getting ready during paid vacation.
  const weeksWorked = weeksPaid - pay.paidWeeksOff;
  const paidHours = pay.paidHoursPerWeek * weeksPaid;
  const commuteHours = pay.commuteHoursPerWeek * weeksWorked;
  const hoursPerYear = paidHours + commuteHours + pay.prepHoursPerWeek * weeksWorked;

  // A salary is what is actually received; an hourly wage is only paid for paid weeks.
  const gross = pay.grossMode === "annual" ? pay.grossMinor : pay.grossMinor * paidHours;
  const afterTax = gross * (1 - pay.taxPercent / 100);
  const net = afterTax - pay.workCostsMinor;

  // Rounded at each step, so the lines always add up to the difference shown.
  const grossHourly = Math.round(gross / paidHours);
  const taxed = Math.round(afterTax / paidHours);
  const lessCosts = Math.round(net / paidHours);
  const lessCommute = Math.round(net / (paidHours + commuteHours));
  const netHourly = Math.round(net / hoursPerYear);
  if (!(netHourly >= 1) || !Number.isSafeInteger(grossHourly)) return fail(NOTHING_LEFT);

  return ok({
    grossHourlyMinor: grossHourly,
    netHourlyMinor: netHourly,
    takes: {
      tax: grossHourly - taxed,
      costs: taxed - lessCosts,
      commute: lessCosts - lessCommute,
      prep: lessCommute - netHourly,
    },
    netAnnualMinor: Math.round(net),
    hoursPerYear,
  });
}

/** Raw text of the pay details form, before validation. */
export interface PayFormValues {
  grossMode: PayDetails["grossMode"];
  grossText: string;
  paidHoursText: string;
  taxText: string;
  workCostsText: string;
  commuteText: string;
  prepText: string;
  paidWeeksText: string;
  unpaidWeeksText: string;
}

export type PayField =
  | "gross"
  | "paidHours"
  | "tax"
  | "workCosts"
  | "commute"
  | "prep"
  | "paidWeeks"
  | "unpaidWeeks";

export type PayResult = { ok: true; value: PayDetails } | { ok: false; error: string; field: PayField };

const invalid = (field: PayField, error: string) => ({ ok: false, field, error }) as const;

/** NaN when it is not a number; a decimal comma is accepted. */
function numberFrom(text: string, blank: number): number {
  const trimmed = text.trim().replace(",", ".");
  return trimmed === "" ? blank : Number(trimmed);
}

const within = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;

/** Validates the form, naming the field at fault. */
export function buildPayDetails(values: PayFormValues, currency: Currency): PayResult {
  const gross = parseMoney(values.grossText, currency);
  if (!gross.ok) return invalid("gross", `Gross pay: ${gross.error}`);

  const paidHours = numberFrom(values.paidHoursText, Number.NaN);
  if (!within(paidHours, 0, 168) || paidHours === 0) {
    return invalid("paidHours", "Enter your paid hours per week, more than 0 and at most 168.");
  }

  const tax = numberFrom(values.taxText, Number.NaN);
  if (!within(tax, 0, 100) || tax === 100) {
    return invalid("tax", "Enter your tax as a percentage from 0 to below 100. Use 0 if you pay none.");
  }

  let workCosts = 0;
  if (!/^[0.,\s]*$/.test(values.workCostsText)) {
    const parsed = parseMoney(values.workCostsText, currency);
    if (!parsed.ok) return invalid("workCosts", `Work costs: ${parsed.error}`);
    workCosts = parsed.value;
  }

  const commute = numberFrom(values.commuteText, 0);
  if (!within(commute, 0, 168 - paidHours)) {
    return invalid("commute", "Enter commute hours per week. A week only has 168 hours.");
  }
  const prep = numberFrom(values.prepText, 0);
  if (!within(prep, 0, 168 - paidHours - commute)) {
    return invalid("prep", "Enter unpaid prep hours per week. A week only has 168 hours.");
  }

  const paidWeeks = numberFrom(values.paidWeeksText, 0);
  if (!within(paidWeeks, 0, 51)) {
    return invalid("paidWeeks", "Paid weeks off must be from 0 to 51.");
  }
  const unpaidWeeks = numberFrom(values.unpaidWeeksText, 0);
  if (!within(unpaidWeeks, 0, 51) || paidWeeks + unpaidWeeks >= WEEKS_PER_YEAR) {
    return invalid("unpaidWeeks", "Your weeks off must leave at least some time at work.");
  }

  const parsed = payDetailsSchema.safeParse({
    grossMode: values.grossMode,
    grossMinor: gross.value,
    paidHoursPerWeek: paidHours,
    taxPercent: tax,
    workCostsMinor: workCosts,
    commuteHoursPerWeek: commute,
    prepHoursPerWeek: prep,
    paidWeeksOff: paidWeeks,
    unpaidWeeksOff: unpaidWeeks,
  });
  return parsed.success
    ? { ok: true, value: parsed.data }
    : invalid("gross", parsed.error.issues[0]?.message ?? "Invalid pay details.");
}

/** Initial form values: the saved details, or blanks. */
export function payFormValues(pay: PayDetails | undefined, currency: Currency): PayFormValues {
  const text = (n: number | undefined) => (n === undefined ? "" : String(n));
  return {
    grossMode: pay?.grossMode ?? "annual",
    grossText: pay ? formatMoneyInput(pay.grossMinor, currency) : "",
    paidHoursText: text(pay?.paidHoursPerWeek),
    taxText: text(pay?.taxPercent),
    workCostsText: pay ? formatMoneyInput(pay.workCostsMinor, currency) : "",
    commuteText: text(pay?.commuteHoursPerWeek),
    prepText: text(pay?.prepHoursPerWeek),
    paidWeeksText: text(pay?.paidWeeksOff),
    unpaidWeeksText: text(pay?.unpaidWeeksOff),
  };
}
