"use client";

import { useRef, useState, type FormEvent } from "react";
import { formatMoney } from "@/lib/money";
import {
  buildPayDetails,
  payBreakdown,
  payFormValues,
  type PayBreakdown,
  type PayField,
  type PayFormValues,
} from "@/lib/pay";
import type { Result } from "@/lib/result";
import type { PayDetails, Settings } from "@/lib/types";
import { LiveMessage } from "./LiveMessage";
import { cardClass, fieldClass, labelClass, primaryButton, secondaryButton } from "./ui";

const ERROR_ID = "pay-error";
const hintClass = "text-sm text-zinc-600 dark:text-zinc-400";

interface Props {
  settings: Settings;
  onSave: (pay: PayDetails) => Result<Settings>;
  onRemove: () => Result<Settings>;
}

type Message = { id: number; kind: "error" | "status"; text: string; field?: PayField };
type TextKey = Exclude<keyof PayFormValues, "grossMode">;

/** What an hour really earns, worked out from gross pay. All of it is optional. */
export function PayPanel({ settings, onSave, onRemove }: Props) {
  const currency = settings.activeCurrency;
  const saved = settings.pay?.[currency];
  const breakdown = saved ? payBreakdown(saved) : null;
  const [values, setValues] = useState(() => payFormValues(saved, currency));
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  // Fixed on mount, so saving or removing never closes it under the user.
  const [initiallyOpen] = useState(Boolean(saved));
  const messageCount = useRef(0);
  const grossRef = useRef<HTMLInputElement>(null);

  const show = (kind: Message["kind"], text: string, field?: PayField) => {
    messageCount.current += 1;
    setMessage({ id: messageCount.current, kind, text, field });
  };

  const update = (patch: Partial<PayFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setMessage(null);
    setConfirming(false);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setConfirming(false);
    const built = buildPayDetails(values, currency);
    if (!built.ok) return show("error", built.error, built.field);
    const result = onSave(built.value);
    if (!result.ok) return show("error", result.error);
    show("status", "Pay details saved.");
  };

  const remove = () => {
    if (!confirming) {
      setConfirming(true);
      return show("status", "Press again to remove your pay details.");
    }
    setConfirming(false);
    const result = onRemove();
    if (!result.ok) return show("error", result.error);
    setValues(payFormValues(undefined, currency));
    show("status", "Pay details removed.");
    // The button that had focus is gone.
    grossRef.current?.focus();
  };

  const field = (key: TextKey, name: PayField, label: string, hint?: string) => {
    const id = `pay-${name}`;
    const wrong = message?.kind === "error" && message.field === name;
    const describedBy = [wrong ? ERROR_ID : null, hint ? `${id}-hint` : null]
      .filter(Boolean)
      .join(" ");
    return (
      <div>
        <label htmlFor={id} className={labelClass}>
          {label}
        </label>
        <input
          id={id}
          ref={name === "gross" ? grossRef : undefined}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={fieldClass}
          value={values[key]}
          aria-invalid={wrong || undefined}
          aria-describedby={describedBy || undefined}
          onChange={(e) => update({ [key]: e.target.value })}
        />
        {hint && (
          <p id={`${id}-hint`} className={`mt-1 ${hintClass}`}>
            {hint}
          </p>
        )}
      </div>
    );
  };

  const hourly = values.grossMode === "hourly";

  return (
    <section aria-labelledby="pay-heading" className={`${cardClass} space-y-4`}>
      <h2 id="pay-heading" className="text-lg font-semibold">
        True net rate ({currency})
      </h2>
      <p className={hintClass}>
        Optional. What an hour of your life really earns once tax, work costs and unpaid
        time are counted.
      </p>

      {breakdown?.ok && <Comparison breakdown={breakdown.value} settings={settings} />}

      <details open={initiallyOpen}>
        <summary className="cursor-pointer py-2 text-sm font-semibold">
          {saved ? "Your pay details" : "Add pay details"}
        </summary>
        <form onSubmit={submit} noValidate className="mt-2 grid gap-3 sm:grid-cols-2">
          <fieldset className="sm:col-span-2">
            <legend className={labelClass}>Your gross pay is a</legend>
            <div className="flex gap-6">
              {(
                [
                  ["annual", "Yearly salary"],
                  ["hourly", "Hourly wage"],
                ] as const
              ).map(([mode, label]) => (
                <label key={mode} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="pay-gross-mode"
                    checked={values.grossMode === mode}
                    onChange={() => update({ grossMode: mode, grossText: "" })}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          {field(
            "grossText",
            "gross",
            `Gross pay (${currency})`,
            hourly ? "Per hour, before tax." : "Per year, before tax: what you actually receive.",
          )}
          {field("paidHoursText", "paidHours", "Paid hours per week")}
          {field("taxText", "tax", "Tax (% of gross pay)", "Your overall rate, from a pay slip.")}
          {field(
            "workCostsText",
            "workCosts",
            `Work costs per year (${currency})`,
            "Travel, work clothes, childcare for work.",
          )}
          {field("commuteText", "commute", "Commute hours per week")}
          {field("prepText", "prep", "Unpaid prep hours per week", "Getting ready, unpaid overtime.")}
          {field("paidWeeksText", "paidWeeks", "Paid weeks off per year", "Vacation and holidays.")}
          {field("unpaidWeeksText", "unpaidWeeks", "Unpaid weeks off per year")}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" className={primaryButton}>
              Save pay details
            </button>
            {saved && (
              <button type="button" className={secondaryButton} onClick={remove}>
                {confirming ? "Confirm removing pay details" : "Remove pay details"}
              </button>
            )}
          </div>
        </form>
      </details>

      <LiveMessage kind="error" id={ERROR_ID} nonce={message?.id}>
        {message?.kind === "error" ? message.text : null}
      </LiveMessage>
      <LiveMessage kind="status" nonce={message?.id}>
        {message?.kind === "status" ? message.text : null}
      </LiveMessage>
    </section>
  );
}

function Comparison({ breakdown, settings }: { breakdown: PayBreakdown; settings: Settings }) {
  const money = (minor: number) => formatMoney(minor, settings.activeCurrency);
  const { takes } = breakdown;
  const lines = [
    ["Tax", takes.tax],
    ["Work costs", takes.costs],
    ["Commute", takes.commute],
    ["Unpaid prep", takes.prep],
  ] as const;

  return (
    <div role="group" aria-label="Gross against true net" className="space-y-3">
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className={hintClass}>Gross</dt>
          <dd className="text-lg font-semibold">{money(breakdown.grossHourlyMinor)} an hour</dd>
        </div>
        <div>
          <dt className={hintClass}>True net</dt>
          <dd className="text-lg font-semibold">{money(breakdown.netHourlyMinor)} an hour</dd>
        </div>
      </dl>
      <div>
        <p className={hintClass}>What each takes off an hour</p>
        <dl className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
          {lines.map(([label, minor]) => (
            <div key={label} className="flex justify-between py-1">
              <dt>{label}</dt>
              <dd>−{money(minor)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
