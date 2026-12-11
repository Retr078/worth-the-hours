"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  billsFor,
  billsPerHour,
  buildBill,
  disposableRate,
  monthlyHours,
  rateBasis,
} from "@/lib/bills";
import { newId } from "@/lib/id";
import { formatMoney, formatMoneyInput } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { Bill, Settings } from "@/lib/types";
import { LiveMessage } from "./LiveMessage";
import { cardClass, fieldClass, labelClass, primaryButton, secondaryButton } from "./ui";

interface Props {
  settings: Settings;
  /** How many decisions were made before any bills were entered. */
  unadjusted: number;
  onSave: (bill: Bill) => Result<Settings>;
  onRemove: (id: string) => Result<Settings>;
  /** Settles those decisions: recalculate them, or leave them as they are. */
  onResolve: (recalculate: boolean) => Result<number>;
}

type Message = { id: number; kind: "error" | "status"; text: string };

/** The bills and subscriptions that come out of pay before a purchase is measured. */
export function BillsPanel({ settings, unadjusted, onSave, onRemove, onResolve }: Props) {
  const currency = settings.activeCurrency;
  const bills = billsFor(settings, currency);
  const rate = disposableRate(settings, currency);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState<"monthly" | "annual">("monthly");
  const [subscription, setSubscription] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const messageCount = useRef(0);
  const nameRef = useRef<HTMLInputElement>(null);

  const show = (kind: Message["kind"], text: string) => {
    messageCount.current += 1;
    setMessage({ id: messageCount.current, kind, text });
  };

  const reset = () => {
    setEditingId(null);
    setName("");
    setAmount("");
    setPeriod("monthly");
    setSubscription(false);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const bill = buildBill(name, amount, currency, editingId ?? newId(), {
      period,
      subscription,
    });
    if (!bill.ok) return show("error", bill.error);
    const saved = onSave(bill.value);
    if (!saved.ok) return show("error", saved.error);
    reset();
    show("status", `Saved “${bill.value.name}”.`);
  };

  const edit = (bill: Bill) => {
    setEditingId(bill.id);
    setName(bill.name);
    setAmount(formatMoneyInput(bill.amountMinor, bill.currency));
    setPeriod(bill.period ?? "monthly");
    setSubscription(Boolean(bill.subscription));
    setMessage(null);
    nameRef.current?.focus();
  };

  const remove = (bill: Bill) => {
    const result = onRemove(bill.id);
    if (!result.ok) return show("error", result.error);
    if (editingId === bill.id) reset();
    show("status", `Removed “${bill.name}”.`);
    // The button that had focus is gone.
    nameRef.current?.focus();
  };

  const resolve = (recalculate: boolean) => {
    const result = onResolve(recalculate);
    if (!result.ok) return show("error", result.error);
    const left = result.value;
    show(
      "status",
      !recalculate
        ? "Earlier decisions kept."
        : left === 0
          ? "Earlier decisions recalculated."
          : `Recalculated, except ${left} whose rate at the time was not above your bills.`,
    );
    nameRef.current?.focus();
  };

  return (
    <section aria-labelledby="bills-heading" className={`${cardClass} space-y-4`}>
      <h2 id="bills-heading" className="text-lg font-semibold">
        Bills and subscriptions ({currency})
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Rent, power and other regular costs come out of your pay first, so purchases are
        measured against what is left. The due date does not matter; for bills that vary,
        enter a typical amount. Do not also log these as purchases, or they count twice.
      </p>

      {bills.length > 0 && (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {bills.map((bill) => (
            <li key={bill.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="mr-auto break-words font-medium">{bill.name}</span>
              <span>
                {formatMoney(bill.amountMinor, currency)}
                {bill.period === "annual" ? " a year" : " a month"}
              </span>
              <button
                type="button"
                className={secondaryButton}
                aria-label={`Edit ${bill.name}`}
                onClick={() => edit(bill)}
              >
                Edit
              </button>
              <button
                type="button"
                className={secondaryButton}
                aria-label={`Remove ${bill.name}`}
                onClick={() => remove(bill)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {bills.length > 0 && rate.ok && (
        <div>
          <p className="font-semibold">
            After bills: {formatMoney(rate.value, currency)} per hour
          </p>
          {settings.pay?.[currency] ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Worked out from your pay details above.
            </p>
          ) : settings.rates[currency]?.source.mode === "hourly" && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Bills are spread over {Math.round(monthlyHours(settings, currency))} working
              hours a month. If that is wrong, update your work hours above.
            </p>
          )}
        </div>
      )}

      <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="bill-name" className={labelClass}>
            Bill name
          </label>
          <input
            id="bill-name"
            ref={nameRef}
            type="text"
            autoComplete="off"
            maxLength={60}
            className={fieldClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="bill-period" className={labelClass}>
            How often
          </label>
          <select
            id="bill-period"
            className={fieldClass}
            value={period}
            onChange={(e) => setPeriod(e.target.value as "monthly" | "annual")}
          >
            <option value="monthly">Every month</option>
            <option value="annual">Every year</option>
          </select>
        </div>
        <div>
          <label htmlFor="bill-amount" className={labelClass}>
            {period === "annual" ? "Yearly" : "Monthly"} amount ({currency})
          </label>
          <input
            id="bill-amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={fieldClass}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={subscription}
            onChange={(e) => setSubscription(e.target.checked)}
          />
          This is a subscription
        </label>
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className={primaryButton}>
            {editingId ? "Save bill" : "Add bill"}
          </button>
          {editingId && (
            <button type="button" className={secondaryButton} onClick={reset}>
              Cancel
            </button>
          )}
        </div>
      </form>

      {/* Taking bills off an old rate only matches disposable income without pay details. */}
      {rateBasis(settings, currency) === "disposable" && !settings.pay?.[currency] && unadjusted > 0 && (
        <div role="group" aria-label="Earlier decisions" className="space-y-3">
          <p className="text-sm">
            Some decisions were made before you entered bills. Recalculating takes about{" "}
            {formatMoney(Math.round(billsPerHour(settings, currency)), currency)} per hour off
            the rate each had at the time. This cannot be undone, so add all your bills first.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryButton} onClick={() => resolve(true)}>
              Recalculate {unadjusted} {unadjusted === 1 ? "decision" : "decisions"}
            </button>
            <button type="button" className={secondaryButton} onClick={() => resolve(false)}>
              Keep as they are
            </button>
          </div>
        </div>
      )}

      <LiveMessage kind="error" nonce={message?.id}>
        {message?.kind === "error" ? message.text : null}
      </LiveMessage>
      <LiveMessage kind="status" nonce={message?.id}>
        {message?.kind === "status" ? message.text : null}
      </LiveMessage>
    </section>
  );
}
