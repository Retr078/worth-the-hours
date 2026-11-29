"use client";

import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { listTimeZones } from "@/lib/calendar";
import { CURRENCIES, type Currency } from "@/lib/currency";
import { formatMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
import {
  applyRate,
  buildProfile,
  buildRateConfig,
  invalidProfileField,
  invalidRateField,
  profileFormValues,
  rateFormValues,
  withProfile,
  type ProfileField,
  type ProfileFormValues,
  type RateField,
  type RateFormValues,
} from "@/lib/settings";
import type { Settings } from "@/lib/types";
import { LiveMessage } from "./LiveMessage";
import { cardClass, fieldClass, labelClass, primaryButton } from "./ui";

const ERROR_ID = "settings-error";

interface Props {
  settings: Settings | null;
  onSave: (settings: Settings) => Result<Settings>;
  /** `onboarding` is the first-use screen: same fields, a different button. */
  variant?: "settings" | "onboarding";
}

type Field = ProfileField | RateField;

/** `field` is set when the typed values were rejected, not when storage failed. */
type Message = { id: number; kind: "error" | "saved"; text: string; field?: Field | null };

export function SettingsForm({ settings, onSave, variant = "settings" }: Props) {
  const modeName = useId();
  const messageCount = useRef(0);
  const [profile, setProfile] = useState<ProfileFormValues>(() => profileFormValues(settings));
  const [values, setValues] = useState<RateFormValues>(() =>
    rateFormValues(settings, settings?.activeCurrency ?? "USD"),
  );
  const [message, setMessage] = useState<Message | null>(null);

  const zones = useMemo(
    () => [...new Set([...listTimeZones(), profile.timeZone])].sort(),
    [profile.timeZone],
  );

  const show = (kind: Message["kind"], text: string, field?: Field | null) => {
    messageCount.current += 1;
    setMessage({ id: messageCount.current, kind, text, field });
  };

  const update = (patch: Partial<RateFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setMessage(null);
  };

  const updateProfile = (patch: Partial<ProfileFormValues>) => {
    setProfile((current) => ({ ...current, ...patch }));
    setMessage(null);
  };

  const changeCurrency = (currency: Currency) => {
    setValues(rateFormValues(settings, currency));
    setMessage(null);
  };

  const monthly = values.mode === "monthly";
  const derived = monthly ? buildRateConfig(values) : null;

  /** aria attributes that tie one input to the validation error about it. */
  const fieldError = (field: Field) =>
    message?.kind === "error" && message.field === field
      ? ({ "aria-invalid": true, "aria-describedby": ERROR_ID } as const)
      : {};

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    const who = buildProfile(profile);
    if (!who.ok) {
      show("error", who.error, invalidProfileField(profile));
      return;
    }
    const rate = buildRateConfig(values);
    if (!rate.ok) {
      show("error", rate.error, invalidRateField(values));
      return;
    }

    const saved = onSave(withProfile(applyRate(settings, values.currency, rate.value), who.value));
    if (saved.ok) show("saved", "Settings saved.");
    else show("error", saved.error);
  };

  return (
    <form onSubmit={handleSubmit} className={`${cardClass} space-y-5`} noValidate>
      <div>
        <label htmlFor="name" className={labelClass}>
          Your name
        </label>
        <input
          id="name"
          type="text"
          autoComplete="name"
          maxLength={60}
          aria-required="true"
          className={fieldClass}
          value={profile.name}
          {...fieldError("name")}
          onChange={(e) => updateProfile({ name: e.target.value })}
        />
      </div>

      <div>
        <label htmlFor="time-zone" className={labelClass}>
          Time zone
        </label>
        <select
          id="time-zone"
          className={fieldClass}
          value={profile.timeZone}
          {...fieldError("timeZone")}
          onChange={(e) => updateProfile({ timeZone: e.target.value })}
        >
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Your days start and end at midnight here, so periods like “last 7 days” match your
          own calendar.
        </p>
      </div>

      <div>
        <label htmlFor="currency" className={labelClass}>
          Currency
        </label>
        <select
          id="currency"
          className={fieldClass}
          value={values.currency}
          onChange={(e) => changeCurrency(e.target.value as Currency)}
        >
          {CURRENCIES.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Each currency keeps its own rate. Amounts are never converted.
        </p>
      </div>

      <fieldset className="space-y-2">
        <legend className={labelClass}>How do you want to enter your pay?</legend>
        <div className="flex gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={modeName}
              checked={!monthly}
              onChange={() => update({ mode: "hourly", amountText: "" })}
            />
            Per hour
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={modeName}
              checked={monthly}
              onChange={() => update({ mode: "monthly", amountText: "" })}
            />
            Per month
          </label>
        </div>
      </fieldset>

      <div>
        <label htmlFor="amount" className={labelClass}>
          {monthly ? "Monthly income" : "Hourly rate"} ({values.currency})
        </label>
        <input
          id="amount"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={fieldClass}
          {...fieldError("amount")}
          value={values.amountText}
          onChange={(e) => update({ amountText: e.target.value })}
        />
      </div>

      {monthly && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="hours-per-day" className={labelClass}>
                Hours per day
              </label>
              <input
                id="hours-per-day"
                type="text"
                inputMode="decimal"
                className={fieldClass}
                {...fieldError("hours")}
                value={values.hoursPerDayText}
                onChange={(e) => update({ hoursPerDayText: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="days-per-month" className={labelClass}>
                Working days per month
              </label>
              <input
                id="days-per-month"
                type="text"
                inputMode="decimal"
                className={fieldClass}
                {...fieldError("days")}
                value={values.weekdaysPerMonthText}
                onChange={(e) => update({ weekdaysPerMonthText: e.target.value })}
              />
            </div>
          </div>
          {derived?.ok && (
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              ≈ {formatMoney(derived.value.hourlyRateMinor, values.currency)} per hour
            </p>
          )}
        </>
      )}

      <LiveMessage kind="error" id={ERROR_ID} nonce={message?.id}>
        {message?.kind === "error" ? message.text : null}
      </LiveMessage>
      <LiveMessage kind="status" nonce={message?.id}>
        {message?.kind === "saved" ? message.text : null}
      </LiveMessage>

      <button type="submit" className={primaryButton}>
        {variant === "onboarding" ? "Get started" : "Save settings"}
      </button>
    </form>
  );
}
