import { formatAmountInput } from "./amount-input";
import { browserTimeZone } from "./calendar";
import type { Currency } from "./currency";
import { parseMoney } from "./money";
import { hourlyRateFromMonthly } from "./rate";
import { fail, ok, type Result } from "./result";
import { profileSchema, rateConfigSchema } from "./schemas";
import type { Profile, RateConfig, Settings } from "./types";

/** Raw text of the settings form, before validation. */
export interface RateFormValues {
  currency: Currency;
  mode: "hourly" | "monthly";
  amountText: string;
  hoursPerDayText: string;
  weekdaysPerMonthText: string;
  /** A part-time worker's hours matter even with an hourly rate. */
  partTime?: boolean;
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

  if (values.mode === "hourly" && !values.partTime) {
    return validated({ hourlyRateMinor: amount.value, source: { mode: "hourly" } });
  }

  const hoursPerDay = parseSchedule(values.hoursPerDayText, "hours per day");
  if (!hoursPerDay.ok) return hoursPerDay;
  const weekdaysPerMonth = parseSchedule(
    values.weekdaysPerMonthText,
    "working days per month",
  );
  if (!weekdaysPerMonth.ok) return weekdaysPerMonth;

  const schedule = {
    hoursPerDay: hoursPerDay.value,
    weekdaysPerMonth: weekdaysPerMonth.value,
  };
  if (values.mode === "hourly") {
    return validated({
      hourlyRateMinor: amount.value,
      source: { mode: "hourly", ...schedule },
    });
  }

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
    ...settings,
    activeCurrency: currency,
    rates: { ...settings?.rates, [currency]: rate },
  };
}

/** Returns new settings with another currency active, keeping every saved rate. */
export function withActiveCurrency(
  settings: Settings | null,
  currency: Currency,
): Settings {
  return { ...settings, activeCurrency: currency, rates: { ...settings?.rates } };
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
      hoursPerDayText: String(rate.source.hoursPerDay ?? DEFAULT_HOURS_TEXT),
      weekdaysPerMonthText: String(rate.source.weekdaysPerMonth ?? DEFAULT_WEEKDAYS_TEXT),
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

/** Raw text of the profile part of the form, before validation. */
export interface ProfileFormValues {
  name: string;
  timeZone: string;
  /** "" until the user has chosen. */
  workType?: "" | "full" | "part";
}

/** Validates the name and time zone. */
export function buildProfile(values: ProfileFormValues): Result<Profile> {
  if (values.workType === "") {
    const rest = profileSchema.safeParse({ ...values, workType: undefined });
    // Report an earlier field first, in the order they appear on screen.
    if (rest.success) return fail("Choose full time or part time.");
    return fail(rest.error.issues[0]?.message ?? "Invalid profile.");
  }
  const parsed = profileSchema.safeParse(values);
  return parsed.success
    ? ok(parsed.data)
    : fail(parsed.error.issues[0]?.message ?? "Invalid profile.");
}

export type ProfileField = "name" | "timeZone" | "workType";

/** Which profile input an error is about, or null when both are valid. */
export function invalidProfileField(values: ProfileFormValues): ProfileField | null {
  const parsed = profileSchema.safeParse({
    ...values,
    workType: values.workType || undefined,
  });
  if (parsed.success) return values.workType === "" ? "workType" : null;
  return parsed.error.issues[0]?.path[0] === "timeZone" ? "timeZone" : "name";
}

/** Returns new settings with the profile set. */
export function withProfile(settings: Settings | null, profile: Profile): Settings {
  return {
    ...settings,
    activeCurrency: settings?.activeCurrency ?? "USD",
    rates: { ...settings?.rates },
    profile,
  };
}

/** Initial profile values: what was saved, or this browser's time zone. */
export function profileFormValues(settings: Settings | null): ProfileFormValues {
  return {
    name: settings?.profile?.name ?? "",
    timeZone: settings?.profile?.timeZone ?? browserTimeZone(),
    // People set up before this question existed were assumed to work full time.
    workType: settings?.profile ? (settings.profile.workType ?? "full") : "",
  };
}

/** The time zone to use for dates: the saved one, or this browser's. */
export function timeZoneFor(settings: Settings | null): string {
  return settings?.profile?.timeZone ?? browserTimeZone();
}

export type RateField = "amount" | "hours" | "days";

/**
 * Which rate input an error is about, so only that field is marked invalid.
 * Returns null when the values are valid.
 */
export function invalidRateField(values: RateFormValues): RateField | null {
  if (!parseMoney(values.amountText, values.currency).ok) return "amount";
  if (values.mode === "hourly" && !values.partTime) return null;

  const hours = parseSchedule(values.hoursPerDayText, "hours per day");
  if (!hours.ok || hours.value <= 0 || hours.value > 24) return "hours";
  const days = parseSchedule(values.weekdaysPerMonthText, "working days per month");
  if (!days.ok || days.value <= 0 || days.value > 23) return "days";
  return buildRateConfig(values).ok ? null : "amount";
}
