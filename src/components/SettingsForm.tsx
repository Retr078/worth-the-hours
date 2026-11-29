"use client";

import { useId, useState, type FormEvent } from "react";
import { CURRENCIES, type Currency } from "@/lib/currency";
import { formatMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
import {
  applyRate,
  buildRateConfig,
  rateFormValues,
  type RateFormValues,
} from "@/lib/settings";
import type { Settings } from "@/lib/types";
import {
  cardClass,
  errorClass,
  fieldClass,
  labelClass,
  primaryButton,
  successClass,
} from "./ui";

interface Props {
  settings: Settings | null;
  onSave: (settings: Settings) => Result<Settings>;
}

type Message = { kind: "error" | "saved"; text: string };

export function SettingsForm({ settings, onSave }: Props) {
  const modeName = useId();
  const [values, setValues] = useState<RateFormValues>(() =>
    rateFormValues(settings, settings?.activeCurrency ?? "USD"),
  );
  const [message, setMessage] = useState<Message | null>(null);

  const update = (patch: Partial<RateFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setMessage(null);
  };

  const changeCurrency = (currency: Currency) => {
    setValues(rateFormValues(settings, currency));
    setMessage(null);
  };

  const monthly = values.mode === "monthly";
  const derived = monthly ? buildRateConfig(values) : null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const rate = buildRateConfig(values);
    if (!rate.ok) {
      setMessage({ kind: "error", text: rate.error });
      return;
    }
    const saved = onSave(applyRate(settings, values.currency, rate.value));
    setMessage(
      saved.ok
        ? { kind: "saved", text: "Settings saved." }
        : { kind: "error", text: saved.error },
    );
  };

  return (
    <form onSubmit={handleSubmit} className={`${cardClass} space-y-5`} noValidate>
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

      {message?.kind === "error" && (
        <p role="alert" className={errorClass}>
          {message.text}
        </p>
      )}
      {message?.kind === "saved" && (
        <p role="status" className={successClass}>
          {message.text}
        </p>
      )}

      <button type="submit" className={primaryButton}>
        Save settings
      </button>
    </form>
  );
}
