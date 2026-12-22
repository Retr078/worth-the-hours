"use client";

import { useRef, useState } from "react";
import { effectiveRate, hoursUnit, rateBasis } from "@/lib/bills";
import { formatHours, hoursCost } from "@/lib/hours";
import { formatMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { Decision, Outcome, Settings, WaitingItem } from "@/lib/types";
import {
  DEFAULT_WAIT_HOURS,
  parseWaitHours,
  timeLeftLabel,
  WAIT_CHOICES,
  waitLabel,
  type WaitHours,
} from "@/lib/waiting";
import { LiveMessage } from "./LiveMessage";
import { cardClass, fieldClass, labelClass, primaryButton, secondaryButton, successButton } from "./ui";

interface Props {
  items: WaitingItem[];
  /** The items to ask about today, longest waiting first. */
  due: WaitingItem[];
  settings: Settings | null;
  /** The moment to count the time left from. */
  now: Date;
  timeZone: string;
  onDecide: (id: string, outcome: Outcome) => Result<Decision>;
  onPostpone: (id: string, hours: WaitHours) => Result<WaitingItem>;
  onRemove: (id: string) => Result<void>;
  /** What buying the item would do to the savings goal, if that can be said. */
  delayNote?: (item: WaitingItem) => string | null;
}

/** Price, and the hours it would take at today's rate. */
function cost(item: WaitingItem, settings: Settings | null): string {
  const price = formatMoney(item.priceMinor, item.currency);
  const rate = effectiveRate(settings, item.currency);
  if (!rate.ok) return price;
  const hours = hoursCost(
    { amountMinor: item.priceMinor, currency: item.currency },
    { amountMinor: rate.value, currency: item.currency },
  );
  return hours.ok ? `${price}, ${formatHours(hours.value)} ${hoursUnit(rateBasis(settings, item.currency))}` : price;
}

/** Asks about one parked item at a time, and lists the rest. */
export function WaitingPanel({ items, due, settings, now, timeZone, onDecide, onPostpone, onRemove, delayNote }: Props) {
  const regionRef = useRef<HTMLDivElement>(null);
  /** The id is bumped so an identical error is announced again. */
  const [error, setError] = useState({ id: 0, text: "" });
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });
  /** The listed item whose removal is waiting to be confirmed. */
  const [removing, setRemoving] = useState<string | null>(null);
  const [again, setAgain] = useState<WaitHours>(DEFAULT_WAIT_HOURS);

  const current = due[0];
  const currentNote = current ? delayNote?.(current) : null;
  const others = items.filter((item) => item.id !== current?.id);

  const announce = (text: string) =>
    setAnnouncement((previous) => ({ id: previous.id + 1, text }));

  const finish = <T,>(result: Result<T>, text: string) => {
    if (!result.ok) {
      setError((previous) => ({ id: previous.id + 1, text: result.error }));
      return;
    }
    setError((previous) => ({ ...previous, text: "" }));
    setRemoving(null);
    // Each item starts again from the usual wait.
    setAgain(DEFAULT_WAIT_HOURS);
    announce(text);
    // The button that held focus may be about to go.
    regionRef.current?.focus();
  };

  const decide = (item: WaitingItem, outcome: Outcome) =>
    finish(
      onDecide(item.id, outcome),
      `${outcome === "buy" ? "Bought" : "Skipped"} “${item.title}”.`,
    );

  return (
    <div ref={regionRef} tabIndex={-1} className="space-y-3 outline-none">
      <div role="status" className="sr-only">
        {announcement.text ? <span key={announcement.id}>{announcement.text}</span> : null}
      </div>
      <LiveMessage kind="error" nonce={error.id}>
        {error.text || null}
      </LiveMessage>

      {current && (
        <section aria-labelledby="waiting-heading" className={`${cardClass} space-y-4`}>
          <h2 id="waiting-heading" className="text-lg font-semibold">
            Still thinking it over?
          </h2>
          <p>{`You waited on “${current.title}” (${cost(current, settings)}). Buy it or skip it?`}</p>
          {currentNote && <p className="text-sm">{currentNote}</p>}
          {/* A double-click must not also answer the item that takes this one's place. */}
          <div>
            <label htmlFor="wait-again-hours" className={labelClass}>
              Wait again for
            </label>
            <select
              id="wait-again-hours"
              className={fieldClass}
              value={again}
              onChange={(event) => setAgain((current) => parseWaitHours(event.target.value) ?? current)}
            >
              {WAIT_CHOICES.map((choice) => (
                <option key={choice.hours} value={choice.hours}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>
          <div
            className="grid gap-3 sm:grid-cols-3"
            onClickCapture={(event) => {
              if (event.detail > 1) event.stopPropagation();
            }}
          >
            <button type="button" className={primaryButton} onClick={() => decide(current, "buy")}>
              Buy it
            </button>
            <button type="button" className={successButton} onClick={() => decide(current, "skip")}>
              Skip it
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={() =>
                finish(
                  onPostpone(current.id, again),
                  `We’ll ask about “${current.title}” again in ${waitLabel(again)}.`,
                )
              }
            >
              Wait again
            </button>
          </div>
        </section>
      )}

      {others.length > 0 && (
        <details className={cardClass}>
          <summary className="cursor-pointer font-semibold">Waiting list ({others.length})</summary>
          <ul className="mt-3 divide-y divide-zinc-200 dark:divide-zinc-800">
            {others.map((item) => {
              const note = delayNote?.(item);
              return (
                <li key={item.id} className="space-y-2 py-3">
                  <p className="break-words">
                    <span className="font-medium">{item.title}</span>
                    <span className="block text-sm text-zinc-600 dark:text-zinc-400">
                      {cost(item, settings)}.{" "}
                      {due.includes(item) ? "Due now" : `Asking ${timeLeftLabel(item, now, timeZone)}`}.
                    </span>
                    {note && <span className="block text-sm">{note}</span>}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={secondaryButton}
                      aria-label={`Buy ${item.title}`}
                      onClick={() => decide(item, "buy")}
                    >
                      Buy
                    </button>
                    <button
                      type="button"
                      className={secondaryButton}
                      aria-label={`Skip ${item.title}`}
                      onClick={() => decide(item, "skip")}
                    >
                      Skip
                    </button>
                    {/* One button for both steps, so keyboard focus stays put. */}
                    <button
                      type="button"
                      className={secondaryButton}
                      aria-label={`${removing === item.id ? "Confirm removing" : "Remove"} ${item.title}`}
                      onClick={() =>
                        removing === item.id
                          ? finish(onRemove(item.id), `Removed “${item.title}”.`)
                          : (setRemoving(item.id), announce(`Press again to remove “${item.title}”.`))
                      }
                      onBlur={() => setRemoving(null)}
                    >
                      {removing === item.id ? "Confirm remove" : "Remove"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}
