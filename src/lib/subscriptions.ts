import { annualOf, billsFor } from "./bills";
import type { Currency } from "./currency";
import { payBreakdown } from "./pay";
import { DEFAULT_HOURS_PER_DAY } from "./rate";
import type { Settings } from "./types";

export interface Drain {
  /** Biggest first. `workdays` is null until there are pay details. */
  items: { id: string; name: string; annualMinor: number; workdays: number | null }[];
  totalAnnualMinor: number;
  totalWorkdays: number | null;
  /** Of a year's net pay, which is also the share of the working year spent earning it. */
  shareOfYear: number | null;
}

/** How many workdays a year each subscription takes to pay for, at the true net rate. */
export function subscriptionDrain(settings: Settings | null, currency: Currency): Drain {
  const pay = settings?.pay?.[currency];
  const breakdown = pay ? payBreakdown(pay) : null;
  const hoursPerDay =
    settings?.rates[currency]?.source.hoursPerDay ?? DEFAULT_HOURS_PER_DAY;
  const perWorkday = breakdown?.ok ? breakdown.value.netHourlyMinor * hoursPerDay : null;
  const workdaysFor = (minor: number) => (perWorkday ? minor / perWorkday : null);

  const items = billsFor(settings, currency)
    .filter((bill) => bill.subscription)
    .map((bill) => ({
      id: bill.id,
      name: bill.name,
      annualMinor: annualOf(bill),
      workdays: workdaysFor(annualOf(bill)),
    }))
    .sort((a, b) => b.annualMinor - a.annualMinor);
  const totalAnnualMinor = items.reduce((sum, item) => sum + item.annualMinor, 0);

  return {
    items,
    totalAnnualMinor,
    totalWorkdays: workdaysFor(totalAnnualMinor),
    shareOfYear: breakdown?.ok ? totalAnnualMinor / breakdown.value.netAnnualMinor : null,
  };
}

/** "3 workdays a year", to one decimal place. */
export function formatWorkdays(days: number): string {
  if (days > 0 && days < 0.1) return "less than 0.1 workdays a year";
  const rounded = Math.round(days * 10) / 10;
  return `${rounded} ${rounded === 1 ? "workday" : "workdays"} a year`;
}
