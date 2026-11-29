import { formatAmountInput } from "./amount-input";
import type { Currency } from "./currency";
import { parseMoney } from "./money";
import { hourlyRateFromMonthly } from "./rate";
import { fail, ok, type Result } from "./result";
import { rateConfigSchema } from "./schemas";
import type { RateConfig, Settings } from "./types";

/** Raw text of the settings form, before validation. */
export interface RateFormValues {
  currency: Currency;
  mode: "hourly" | "monthly";
  amountText: string;
  hoursPerDayText: string;
  weekdaysPerMonthText: string;
}

const DEFAULT_HOURS_TEXT = "8";
/** 260 / 12, rounded for display. */
const DEFAULT_WEEKDAYS_TEXT = "21.67";

function parseSchedule(text: string, label: string): Result<number> {
  const trimmed = text.trim();
  const value = trimmed === "" ? Number.NaN : Number(trimmed);
  return Number.isFinite(value) ? ok(value) : fail(`Enter a valid number for ${label}.`);
}

/** Validates the form and returns the rate to store for one currency. */
export function buildRateConfig(values: RateFormValues): Result<RateConfig> {
  const amount = parseMoney(values.amountText, values.currency);
  if (!amount.ok) return amount;

  if (values.mode === "hourly") {
    return validated({ hourlyRateMinor: amount.value, source: { mode: "hourly" } });
  }

  const hoursPerDay = parseSchedule(values.hoursPerDayText, "hours per day");
  if (!hoursPerDay.ok) return hoursPerDay;
  const weekdaysPerMonth = parseSchedule(
    values.weekdaysPerMonthText,
    "working days per month",
  );
  if (!weekdaysPerMonth.ok) return weekdaysPerMonth;

  const hourly = hourlyRateFromMonthly(
    { amountMinor: amount.value, currency: values.currency },
    { hoursPerDay: hoursPerDay.value, weekdaysPerMonth: weekdaysPerMonth.value },
  );
  if (!hourly.ok) return hourly;

  return validated({
    hourlyRateMinor: hourly.value.amountMinor,
    source: {
      mode: "monthly",
      monthlyIncomeMinor: amount.value,
      hoursPerDay: hoursPerDay.value,
      weekdaysPerMonth: weekdaysPerMonth.value,
    },
  });
}

function validated(config: unknown): Result<RateConfig> {
  const parsed = rateConfigSchema.safeParse(config);
  return parsed.success
    ? ok(parsed.data)
    : fail(parsed.error.issues[0]?.message ?? "Invalid rate.");
}

/** Returns new settings with this currency's rate set and made active. */
export function applyRate(
  settings: Settings | null,
  currency: Currency,
  rate: RateConfig,
): Settings {
  return {
    activeCurrency: currency,
    rates: { ...settings?.rates, [currency]: rate },
  };
}

/** Returns new settings with another currency active, keeping every saved rate. */
export function withActiveCurrency(
  settings: Settings | null,
  currency: Currency,
): Settings {
  return { activeCurrency: currency, rates: { ...settings?.rates } };
}

/** Initial form values for a currency, from its saved rate if there is one. */
export function rateFormValues(
  settings: Settings | null,
  currency: Currency,
): RateFormValues {
  const defaults = {
    currency,
    hoursPerDayText: DEFAULT_HOURS_TEXT,
    weekdaysPerMonthText: DEFAULT_WEEKDAYS_TEXT,
  };
  const rate = settings?.rates[currency];

  if (!rate) return { ...defaults, mode: "hourly", amountText: "" };

  if (rate.source.mode === "hourly") {
    return {
      ...defaults,
      mode: "hourly",
      amountText: formatAmountInput(rate.hourlyRateMinor, currency),
    };
  }

  return {
    currency,
    mode: "monthly",
    amountText: formatAmountInput(rate.source.monthlyIncomeMinor, currency),
    hoursPerDayText: String(rate.source.hoursPerDay),
    weekdaysPerMonthText: String(rate.source.weekdaysPerMonth),
  };
}
