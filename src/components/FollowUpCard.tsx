"use client";

import { useRef, useState } from "react";
import { choicesFor, followUpLabel, type FollowUpChoice } from "@/lib/followup";
import { formatHours } from "@/lib/hours";
import { formatMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { Decision } from "@/lib/types";
import { WAIT_DAYS } from "@/lib/waiting";
import { LiveMessage } from "./LiveMessage";
import { cardClass, primaryButton, secondaryButton } from "./ui";

const BUTTON_TEXT: Record<FollowUpChoice, string> = {
  "still-skipped": "Still glad I skipped it",
  "bought-anyway": "I bought it anyway",
  "worth-it": "It was worth it",
  regret: "I regret it",
};

interface Props {
  /** Decisions waiting for a look back, oldest first. */
  due: Decision[];
  onAnswer: (id: string, choice: FollowUpChoice) => Result<Decision>;
  onLater: (id: string) => Result<Decision>;
}

/** Asks about the oldest decision that is due, one at a time. */
export function FollowUpCard({ due, onAnswer, onLater }: Props) {
  const regionRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });

  const current = due[0];

  /** Shows the error, or announces what was saved. */
  const finish = (result: Result<Decision>, text: (saved: Decision) => string) => {
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setAnnouncement((previous) => ({ id: previous.id + 1, text: text(result.value) }));
    // The buttons that held focus are about to go; keep the user's place on the card.
    regionRef.current?.focus();
  };

  const answer = (decision: Decision, choice: FollowUpChoice) =>
    finish(
      onAnswer(decision.id, choice),
      (saved) => `Saved your answer for “${decision.title}”: ${followUpLabel(saved) ?? ""}.`,
    );

  const later = (decision: Decision) =>
    finish(
      onLater(decision.id),
      () => `We’ll ask about “${decision.title}” again in ${WAIT_DAYS} days.`,
    );

  return (
    <div ref={regionRef} tabIndex={-1} className="outline-none">
      <div role="status" className="sr-only">
        {announcement.text ? <span key={announcement.id}>{announcement.text}</span> : null}
      </div>

      {current && (
        <section aria-labelledby="follow-up-heading" className={`${cardClass} space-y-4`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="follow-up-heading" className="text-lg font-semibold">
              Looking back
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {`1 of ${due.length} waiting`}
            </p>
          </div>

          <p>
            {`You ${current.outcome === "skip" ? "skipped" : "bought"} “${current.title}” ` +
              `(${formatMoney(current.priceMinor, current.currency)}, ` +
              `${formatHours(current.hoursCost)} of work). ` +
              (current.outcome === "skip" ? "Still glad you did?" : "Was it worth it?")}
          </p>

          <LiveMessage kind="error">{error}</LiveMessage>

          <div className="grid gap-3 sm:grid-cols-2">
            {choicesFor(current.outcome).map((choice, index) => (
              <button
                key={choice}
                type="button"
                className={index === 0 ? primaryButton : secondaryButton}
                onClick={() => answer(current, choice)}
              >
                {BUTTON_TEXT[choice]}
              </button>
            ))}
            <button
              type="button"
              className={`${secondaryButton} sm:col-span-2`}
              onClick={() => later(current)}
            >
              Ask me later
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
