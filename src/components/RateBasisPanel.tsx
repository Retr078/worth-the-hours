"use client";

import { useRef, useState } from "react";
import { availableBases, rateBasis, rateFor } from "@/lib/bills";
import { formatMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { RateBasis, Settings } from "@/lib/types";
import { LiveMessage } from "./LiveMessage";
import { cardClass } from "./ui";

const BASES: Record<RateBasis, { label: string; explanation: string }> = {
  standard: { label: "Standard", explanation: "The rate you entered under your pay." },
  net: { label: "True net", explanation: "After tax and work costs, counting unpaid hours." },
  disposable: { label: "Disposable", explanation: "What is left once your monthly bills are paid." },
};

interface Props {
  settings: Settings;
  onChoose: (basis: RateBasis) => Result<Settings>;
}

/** Which hourly rate purchases are measured with. Past decisions are not changed. */
export function RateBasisPanel({ settings, onChoose }: Props) {
  const currency = settings.activeCurrency;
  const [error, setError] = useState<{ id: number; text: string } | null>(null);
  const errorCount = useRef(0);
  const available = availableBases(settings, currency);
  if (available.length < 2) return null;

  const current = rateBasis(settings, currency);
  // Shown even for a basis not in use, so bills outgrowing pay never goes unnoticed.
  const warning = available
    .map((basis) => rateFor(settings, currency, basis))
    .find((rate) => !rate.ok);

  const choose = (basis: RateBasis) => {
    const result = onChoose(basis);
    if (result.ok) return setError(null);
    errorCount.current += 1;
    setError({ id: errorCount.current, text: result.error });
  };

  return (
    <div role="radiogroup" aria-labelledby="basis-heading" className={`${cardClass} space-y-3`}>
      <h2 id="basis-heading" className="text-lg font-semibold">
        Rate used for purchases ({currency})
      </h2>
      {available.map((basis) => {
        const rate = rateFor(settings, currency, basis);
        return (
          <label key={basis} className="flex items-start gap-3">
            <input
              type="radio"
              name="rate-basis"
              className="mt-1"
              checked={current === basis}
              onChange={() => choose(basis)}
            />
            <span>
              <span className="block font-medium">
                {BASES[basis].label}:{" "}
                {rate.ok ? `${formatMoney(rate.value, currency)} an hour` : "unavailable"}
              </span>
              <span className="block text-sm text-zinc-600 dark:text-zinc-400">
                {BASES[basis].explanation}
              </span>
            </span>
          </label>
        );
      })}
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Decisions you already made keep the rate they were made at.
      </p>
      {warning && !warning.ok && (
        <p className="font-medium text-red-700 dark:text-red-400">{warning.error}</p>
      )}
      <LiveMessage kind="error" nonce={error?.id}>
        {error?.text ?? null}
      </LiveMessage>
    </div>
  );
}
