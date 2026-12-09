"use client";

import { useRef, useState, type FormEvent } from "react";
import { formatMoneyInput } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { Settings } from "@/lib/types";
import { LiveMessage } from "./LiveMessage";
import { cardClass, fieldClass, labelClass, primaryButton, secondaryButton } from "./ui";

interface Props {
  settings: Settings;
  onSave: (name: string, amountText: string) => Result<Settings>;
  onRemove: () => Result<Settings>;
}

type Message = { id: number; kind: "error" | "status"; text: string };

/** Set, change or remove the savings goal for the active currency. */
export function GoalPanel({ settings, onSave, onRemove }: Props) {
  const currency = settings.activeCurrency;
  const goal = settings.goals?.[currency];
  const [name, setName] = useState(goal?.name ?? "");
  const [amount, setAmount] = useState(
    goal ? formatMoneyInput(goal.targetMinor, currency) : "",
  );
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const messageCount = useRef(0);
  const nameRef = useRef<HTMLInputElement>(null);

  const show = (kind: Message["kind"], text: string) => {
    messageCount.current += 1;
    setMessage({ id: messageCount.current, kind, text });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const saved = onSave(name, amount);
    if (!saved.ok) return show("error", saved.error);
    show("status", "Goal saved.");
  };

  const remove = () => {
    if (!confirming) {
      setConfirming(true);
      return show("status", "Press again to remove the goal and its progress.");
    }
    const result = onRemove();
    if (!result.ok) return show("error", result.error);
    setConfirming(false);
    setName("");
    setAmount("");
    show("status", "Goal removed.");
    // The button that had focus is gone.
    nameRef.current?.focus();
  };

  return (
    <section aria-labelledby="goal-heading" className={`${cardClass} space-y-4`}>
      <h2 id="goal-heading" className="text-lg font-semibold">
        Savings goal ({currency})
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Purchases you skip after setting a goal count toward it. Skipping only saves money if
        you also set it aside. To start counting afresh, remove the goal and set a new one.
      </p>
      <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
        <div>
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
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className={primaryButton}>
            {goal ? "Update goal" : "Set goal"}
          </button>
          {goal && (
            <button
              type="button"
              className={secondaryButton}
              onClick={remove}
              onBlur={() => setConfirming(false)}
            >
              {confirming ? "Confirm removing goal" : "Remove goal"}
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
