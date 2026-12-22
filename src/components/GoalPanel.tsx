"use client";

import { useRef, useState, type FormEvent } from "react";
import { goalsFor, selectedGoal, type GoalFormValues } from "@/lib/goal";
import { newId } from "@/lib/id";
import { formatMoney, formatMoneyInput } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { Goal, Settings } from "@/lib/types";
import { LiveMessage } from "./LiveMessage";
import { cardClass, fieldClass, labelClass, primaryButton, secondaryButton } from "./ui";

interface Props {
  settings: Settings;
  onSave: (values: GoalFormValues) => Result<Settings>;
  onSelect: (id: string) => Result<Settings>;
  onRemove: (id: string) => Result<Settings>;
}

type Message = { id: number; kind: "error" | "status"; text: string };

const hintClass = "text-sm text-zinc-600 dark:text-zinc-400";

/** The savings goals for the active currency, one of which is being saved for. */
export function GoalPanel({ settings, onSave, onSelect, onRemove }: Props) {
  const currency = settings.activeCurrency;
  const goals = goalsFor(settings, currency);
  const selected = selectedGoal(settings, currency);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [monthly, setMonthly] = useState("");
  /** The goal whose removal is waiting to be confirmed. */
  const [removing, setRemoving] = useState<string | null>(null);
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
    setMonthly("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const saved = onSave({
      id: editingId ?? newId(),
      name,
      amountText: amount,
      monthlyText: monthly,
      ...(editingId ? { editing: true } : {}),
    });
    if (!saved.ok) return show("error", saved.error);
    reset();
    show("status", "Goal saved.");
  };

  const edit = (goal: Goal) => {
    setEditingId(goal.id);
    setName(goal.name);
    setAmount(formatMoneyInput(goal.targetMinor, currency));
    setMonthly(goal.monthlyMinor ? formatMoneyInput(goal.monthlyMinor, currency) : "");
    setMessage(null);
    nameRef.current?.focus();
  };

  const select = (goal: Goal) => {
    const result = onSelect(goal.id);
    if (!result.ok) return show("error", result.error);
    show("status", `Now saving for “${goal.name}”.`);
  };

  const remove = (goal: Goal) => {
    if (removing !== goal.id) {
      setRemoving(goal.id);
      return show("status", `Press again to remove “${goal.name}” and its progress.`);
    }
    const result = onRemove(goal.id);
    if (!result.ok) return show("error", result.error);
    setRemoving(null);
    if (editingId === goal.id) reset();
    const next = selectedGoal(result.value, currency);
    show(
      "status",
      `Removed “${goal.name}”.` +
        (goal.id === selected?.id && next ? ` Now saving for “${next.name}”.` : ""),
    );
    // The button that had focus is gone.
    nameRef.current?.focus();
  };

  return (
    <section aria-labelledby="goal-heading" className={`${cardClass} space-y-4`}>
      <h2 id="goal-heading" className="text-lg font-semibold">
        Savings goals ({currency})
      </h2>
      <p className={hintClass}>
        Purchases you skip count toward the goal picked at the time. Skipping only saves money
        if you also set it aside. The monthly amount is what dates the goal.
      </p>

      {goals.length > 0 && (
        <fieldset>
          <legend className={labelClass}>Saving for</legend>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {goals.map((goal) => (
              <li key={goal.id} className="flex flex-wrap items-center gap-2 py-2">
                <label className="mr-auto flex min-h-11 items-center gap-3">
                  <input
                    type="radio"
                    name="selected-goal"
                    checked={goal.id === selected?.id}
                    onChange={() => select(goal)}
                  />
                  <span className="break-words">
                    <span className="block font-medium">{goal.name}</span>
                    <span className={`block ${hintClass}`}>
                      {formatMoney(goal.targetMinor, currency)}
                      {goal.monthlyMinor
                        ? `, ${formatMoney(goal.monthlyMinor, currency)} a month`
                        : ", nothing monthly"}
                    </span>
                  </span>
                </label>
                <button
                  type="button"
                  className={secondaryButton}
                  aria-label={`Edit ${goal.name}`}
                  onClick={() => edit(goal)}
                >
                  Edit
                </button>
                {/* One button for both steps, so keyboard focus stays put. */}
                <button
                  type="button"
                  className={secondaryButton}
                  aria-label={`${removing === goal.id ? "Confirm removing" : "Remove"} ${goal.name}`}
                  onClick={() => remove(goal)}
                  onBlur={() => setRemoving(null)}
                >
                  {removing === goal.id ? "Confirm remove" : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="goal-name" className={labelClass}>
            Goal name
          </label>
          <input
            id="goal-name"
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
          <label htmlFor="goal-amount" className={labelClass}>
            Target amount ({currency})
          </label>
          <input
            id="goal-amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={fieldClass}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="goal-monthly" className={labelClass}>
            Saved each month ({currency})
          </label>
          <input
            id="goal-monthly"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={fieldClass}
            value={monthly}
            onChange={(e) => setMonthly(e.target.value)}
          />
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className={primaryButton}>
            {editingId ? "Update goal" : goals.length > 0 ? "Add goal" : "Set goal"}
          </button>
          {editingId && (
            <button
              type="button"
              className={secondaryButton}
              onClick={() => {
                reset();
                // This button is about to go.
                nameRef.current?.focus();
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <LiveMessage kind="error" nonce={message?.id}>
        {message?.kind === "error" ? message.text : null}
      </LiveMessage>
      <LiveMessage kind="status" nonce={message?.id}>
        {message?.kind === "status" ? message.text : null}
      </LiveMessage>
    </section>
  );
}
