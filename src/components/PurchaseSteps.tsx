"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { effectiveRate, hoursUnit, otherRate, rateBasis } from "@/lib/bills";
import { dayKey, dayPartsOf } from "@/lib/calendar";
import { CURRENCIES, type Currency } from "@/lib/currency";
import type { DecisionInput } from "@/lib/decision";
import { goalProgress, selectedGoal } from "@/lib/goal";
import { formatHours, hoursCost } from "@/lib/hours";
import { formatMoney, parseMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
import { timeZoneFor } from "@/lib/settings";
import type { Context, Decision, Outcome, RateBasis, Settings, Tag, WaitingItem } from "@/lib/types";
import {
  DEFAULT_WAIT_HOURS,
  parseWaitHours,
  WAIT_CHOICES,
  waitLabel,
  type WaitHours,
  type WaitingInput,
} from "@/lib/waiting";
import { ContextPicker } from "./ContextPicker";
import type { Effect } from "./DecisionEffect";
import { GoalImpact } from "./GoalImpact";
import { LiveMessage } from "./LiveMessage";
import {
  buyButton,
  chipClass,
  fieldClass,
  labelClass,
  primaryButton,
  secondaryButton,
  successButton,
  waitButton,
} from "./ui";

const ERROR_ID = "decision-error";
const PREVIEW_ID = "price-preview";

const STEPS = ["title", "price", "tag", "date", "context", "decide"] as const;

const SUFFIX: Record<RateBasis, string> = {
  standard: "",
  net: " true net",
  disposable: " after bills",
};

/** Which input an error is about, so it can be marked invalid and linked. */
type ErrorField = "title" | "price" | "tag" | "new-tag" | "date" | null;

/** What was saved, for the page behind the card to report. */
export interface Saved {
  text: string;
  tone: Outcome | "wait";
  effect: Effect;
}

export interface PurchaseProps {
  settings: Settings | null;
  tags: Tag[];
  /** Past decisions, for how far the goal has come. */
  decisions?: readonly Decision[];
  onRecord: (input: DecisionInput) => Result<Decision>;
  /** Parks the item without deciding. */
  onWait: (input: WaitingInput, hours: WaitHours) => Result<WaitingItem>;
  onAddTag: (name: string) => Result<Tag>;
  /** Remembers the chosen currency for next time. */
  onChangeCurrency: (currency: Currency) => Result<Settings>;
}

interface Props extends PurchaseProps {
  onSaved: (saved: Saved) => void;
  onClose: () => void;
}

/** The second half of a double-click must not answer the question that slides in under it. */
const ignoreDoubleClick = (event: MouseEvent) => {
  if (event.detail <= 1) return;
  event.preventDefault();
  event.stopPropagation();
};

/** The purchase questions, one at a time, ending in Buy, Skip or Wait. */
export function PurchaseSteps({
  settings,
  tags,
  decisions = [],
  onRecord,
  onWait,
  onAddTag,
  onChangeCurrency,
  onSaved,
  onClose,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [back, setBack] = useState(false);
  const [title, setTitle] = useState("");
  const [priceText, setPriceText] = useState("");
  const [tagId, setTagId] = useState("");
  const [newTag, setNewTag] = useState("");
  const [waitHours, setWaitHours] = useState<WaitHours>(DEFAULT_WAIT_HOURS);
  /** null means today; "" while an earlier date is still being entered. */
  const [date, setDate] = useState<string | null>(null);
  const [context, setContext] = useState<Context | undefined>(undefined);
  const [error, setError] = useState<{ text: string; field: ErrorField } | null>(null);
  /** Bumped for every error so one identical to the last is announced again. */
  const [nonce, setNonce] = useState(0);

  const step = STEPS[index];
  // Only a new question takes focus; typing within one never moves it.
  useLayoutEffect(() => {
    panelRef.current?.querySelector<HTMLElement>("[data-focus]")?.focus();
  }, [index]);

  const currency = settings?.activeCurrency ?? "USD";
  const rate = effectiveRate(settings, currency);
  const basis = rateBasis(settings, currency);
  const price = parseMoney(priceText, currency);
  const hoursAt = (rateMinor: number) =>
    price.ok
      ? hoursCost({ amountMinor: price.value, currency }, { amountMinor: rateMinor, currency })
      : null;
  const hours = rate.ok ? hoursAt(rate.value) : null;
  const second = otherRate(settings, currency);
  const secondHours = second ? hoursAt(second.rateMinor) : null;
  const today = dayKey(dayPartsOf(new Date(), timeZoneFor(settings)));
  const tagName = tags.find((tag) => tag.id === tagId)?.name;

  const showError = (text: string, field: ErrorField = null) => {
    setError({ text, field });
    setNonce((n) => n + 1);
  };
  /** aria attributes that tie a field to the error message about it. */
  const fieldError = (field: ErrorField) =>
    error?.field === field
      ? ({ "aria-invalid": true, "aria-describedby": ERROR_ID } as const)
      : {};
  const edit = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setError(null);
  };

  const go = (change: 1 | -1) => {
    setError(null);
    setBack(change < 0);
    setIndex(index + change);
  };

  /** Checks this question's answer before moving on. */
  const next = () => {
    if (step === "title" && !title.trim()) return showError("Say what it is first.", "title");
    if (step === "price" && !price.ok) return showError(price.error, "price");
    if (step === "price" && !rate.ok) return;
    if (step === "tag" && !tagId) return showError("Choose a tag.", "tag");
    if (step === "date" && date === "") return showError("Enter a valid date.", "date");
    if (step === "date" && date && date > today) return showError("The date cannot be in the future.", "date");
    if (step !== "decide") go(1);
  };

  const changeCurrency = (value: Currency) => {
    const result = onChangeCurrency(value);
    if (result.ok) setError(null);
    else showError(result.error);
    // An amount typed for one currency means something else in another.
    setPriceText("");
  };

  const addTag = () => {
    const result = onAddTag(newTag);
    if (!result.ok) return showError(result.error, "new-tag");
    setTagId(result.value.id);
    setNewTag("");
    go(1);
  };

  /** The selected goal before and after this skip, as fractions. */
  const goalFill = (skipped: Decision): Effect["goal"] => {
    const goal = selectedGoal(settings, currency);
    if (!goal) return undefined;
    const part = (list: readonly Decision[]) =>
      Math.min(1, goalProgress(goal, currency, list).savedMinor / goal.targetMinor);
    return { name: goal.name, from: part(decisions), to: part([...decisions, skipped]) };
  };

  const item = (priceMinor: number) => ({
    title,
    priceMinor,
    currency,
    tagId,
    ...(context ? { context } : {}),
  });

  const decide = (outcome: Outcome) => {
    if (!price.ok) return showError(price.error);
    const result = onRecord({ ...item(price.value), outcome, ...(date ? { date } : {}) });
    if (!result.ok) return showError(result.error);

    const { title: savedTitle, priceMinor, hoursCost: spentHours } = result.value;
    const amount = `${formatMoney(priceMinor, currency)} (${formatHours(spentHours)} ${hoursUnit(basis)})`;
    onSaved({
      text:
        outcome === "skip"
          ? `Skipped “${savedTitle}”. You saved ${amount}.`
          : `Bought “${savedTitle}”. You spent ${amount}.`,
      tone: outcome,
      effect: { kind: outcome, hours: spentHours, goal: outcome === "skip" ? goalFill(result.value) : undefined },
    });
  };

  const wait = () => {
    if (!price.ok) return showError(price.error);
    const result = onWait(item(price.value), waitHours);
    if (!result.ok) return showError(result.error);
    onSaved({
      text: `Waiting on “${result.value.title}”. We’ll ask again in ${waitLabel(waitHours)}.`,
      tone: "wait",
      effect: { kind: "wait", hours: hours?.ok ? hours.value : 0, waitHours },
    });
  };

  const preview = (
    <div id={PREVIEW_ID}>
      {rate.ok && hours?.ok && (
        <div className="rounded-2xl bg-ticket p-4 text-white">
          <p>
            <span className="block font-clock text-5xl font-bold leading-none tabular-nums">
              {formatHours(hours.value)} {hoursUnit(basis)}
            </span>
            <span className="mt-1 block text-sm text-zinc-300">
              at {formatMoney(rate.value, currency)}/hour
              {SUFFIX[basis]}
            </span>
          </p>
          {/* One block for each hour punched in to pay for it. */}
          <div aria-hidden="true" className="mt-3 flex flex-wrap items-center gap-1.5">
            {Array.from({ length: Math.min(Math.ceil(hours.value), 24) }, (_, i) => (
              <span
                key={i}
                className="fx-punch-in size-5 rounded bg-punch"
                style={{ "--delay": `${i * 30}ms` } as CSSProperties}
              />
            ))}
            {hours.value > 24 && <span className="text-sm">+{Math.ceil(hours.value) - 24}</span>}
          </div>
        </div>
      )}
      {second && secondHours?.ok && (
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {formatHours(secondHours.value)} {hoursUnit(second.basis)}
          {SUFFIX[second.basis] && ` (${SUFFIX[second.basis].trim()})`}
        </p>
      )}
    </div>
  );

  /** Questions answered by a tap take focus on the heading, so it is read out first. */
  const question = (text: ReactNode, focus = true) => (
    <h2
      {...(focus ? { tabIndex: -1, "data-focus": true } : {})}
      className="text-balance break-words text-2xl font-bold tracking-tight outline-none"
    >
      {text}
    </h2>
  );

  const panels: Record<(typeof STEPS)[number], () => ReactNode> = {
    title: () => (
      <>
        {question(<label htmlFor="title">What is it?</label>, false)}
        <input
          id="title"
          data-focus
          type="text"
          autoComplete="off"
          enterKeyHint="next"
          maxLength={120}
          className={`${fieldClass} min-h-12 text-lg`}
          value={title}
          {...fieldError("title")}
          onChange={(e) => edit(setTitle)(e.target.value)}
        />
      </>
    ),
    price: () => (
      <>
        {question("How much does it cost?", false)}
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div>
            <label htmlFor="price" className={labelClass}>
              Price ({currency})
            </label>
            <input
              id="price"
              data-focus
              type="text"
              inputMode="decimal"
              enterKeyHint="next"
              autoComplete="off"
              className={`${fieldClass} min-h-12 text-lg`}
              value={priceText}
              {...fieldError("price")}
              // Read with the field rather than announced on every keystroke.
              aria-describedby={
                [error?.field === "price" && ERROR_ID, hours?.ok && PREVIEW_ID].filter(Boolean).join(" ") || undefined
              }
              onChange={(e) => edit(setPriceText)(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="currency" className={labelClass}>
              Currency
            </label>
            <select
              id="currency"
              className={`${fieldClass} min-h-12`}
              value={currency}
              onChange={(e) => changeCurrency(e.target.value as Currency)}
            >
              {CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>
        {rate.ok ? (
          preview
        ) : (
          <p>
            {settings?.rates[currency]
              ? rate.error
              : `Set your hourly rate for ${currency} to start. You can enter it directly or work it out from your monthly income.`}{" "}
            <Link href="/settings" className="font-semibold text-emerald-700 underline dark:text-emerald-400">
              Go to Settings
            </Link>
          </p>
        )}
      </>
    ),
    tag: () => (
      <>
        {question("What kind of purchase is it?")}
        <div
          role="group"
          aria-label="Tag"
          aria-describedby={error?.field === "tag" ? ERROR_ID : undefined}
          className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              aria-pressed={tag.id === tagId}
              className={`${chipClass(tag.id === tagId)} max-w-full break-words`}
              onClick={() => {
                setTagId(tag.id);
                go(1);
              }}
            >
              {tag.name}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="new-tag" className={labelClass}>
              New tag
            </label>
            <input
              id="new-tag"
              type="text"
              autoComplete="off"
              maxLength={40}
              className={fieldClass}
              value={newTag}
              {...fieldError("new-tag")}
              onChange={(e) => edit(setNewTag)(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTag();
                }
              }}
            />
          </div>
          <button type="button" className={secondaryButton} onClick={addTag}>
            Add tag
          </button>
        </div>
      </>
    ),
    date: () => (
      <>
        {question("Is this from today?")}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            className={date === null ? primaryButton : secondaryButton}
            onClick={() => {
              setDate(null);
              go(1);
            }}
          >
            Yes, today
          </button>
          <button
            type="button"
            aria-expanded={date !== null}
            className={date === null ? secondaryButton : primaryButton}
            onClick={() => edit(setDate)(date ?? "")}
          >
            No, earlier
          </button>
        </div>
        {date !== null && (
          <div className="fx-step">
            <label htmlFor="date" className={labelClass}>
              Date
            </label>
            <input
              id="date"
              type="date"
              max={today}
              className={fieldClass}
              value={date}
              {...fieldError("date")}
              onChange={(e) => edit(setDate)(e.target.value)}
            />
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Your current rate is used.</p>
          </div>
        )}
      </>
    ),
    context: () => (
      <>
        {question("What was going on?")}
        <ContextPicker value={context} onChange={edit(setContext)} />
      </>
    ),
    decide: () => (
      <>
        {question("Is it worth it?")}
        <p className="break-words">
          {[title.trim(), price.ok && formatMoney(price.value, currency), tagName, date].filter(Boolean).join(" · ")}
        </p>
        {preview}
        {price.ok && (
          <GoalImpact settings={settings} decisions={decisions} currency={currency} priceMinor={price.value} />
        )}
        <div className={`grid gap-3 ${date ? "grid-cols-2" : "grid-cols-3"}`}>
          <button type="button" className={buyButton} onClick={() => decide("buy")}>
            Buy
          </button>
          <button type="button" className={successButton} onClick={() => decide("skip")}>
            Skip
          </button>
          {/* An earlier purchase already happened, so there is nothing to wait for. */}
          {!date && (
            <button type="button" className={waitButton} onClick={wait}>
              Wait
            </button>
          )}
        </div>
        {!date && (
          <div>
            <label htmlFor="wait-hours" className={labelClass}>
              Wait for
            </label>
            <select
              id="wait-hours"
              className={fieldClass}
              value={waitHours}
              onChange={(event) => setWaitHours((current) => parseWaitHours(event.target.value) ?? current)}
            >
              {WAIT_CHOICES.map((choice) => (
                <option key={choice.hours} value={choice.hours}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Buy records what you spend. Skip records what you save.
          {!date && " Wait asks again after the time set in “Wait for”."}
        </p>
      </>
    ),
  };

  const canContinue = step === "price" ? rate.ok : step === "date" ? date !== null : step !== "decide";

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        next();
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      {/* The top of a time card: every answer punches a slot. */}
      <div className="flex items-center gap-3 bg-ticket py-2 pl-5 pr-2 text-white">
        <div aria-hidden="true" className="flex gap-1.5">
          {STEPS.map((name, i) => (
            <span
              key={name}
              className={`relative size-5 rounded transition-colors duration-200 ${
                i < index ? "bg-punch" : i === index ? "bg-white/20 ring-2 ring-punch" : "bg-white/20"
              }`}
              style={{ "--delay": "-200ms" } as CSSProperties}
            >
              {i < index && (
                <>
                  <span className="fx-hole absolute inset-1.5 rounded-full bg-ticket" />
                  <span className="fx-chad absolute inset-1.5 rounded-full bg-punch" />
                </>
              )}
            </span>
          ))}
        </div>
        <p className="text-sm tabular-nums text-zinc-300">{`${index + 1} of ${STEPS.length}`}</p>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="ml-auto grid size-11 place-items-center rounded-lg transition-[background-color,scale] hover:bg-white/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-punch active:scale-90 motion-reduce:active:scale-100"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="m5 5 10 10M15 5 5 15" />
          </svg>
        </button>
      </div>

      <div className="min-h-72 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-5">
        <div
          key={step}
          ref={panelRef}
          className="fx-step space-y-4"
          style={{ "--from-x": back ? "-48px" : "48px" } as CSSProperties}
          // Context chips never move on, so tapping one on and off quickly is fine there.
          onClickCapture={step === "context" ? undefined : ignoreDoubleClick}
        >
          {panels[step]()}
        </div>
        <LiveMessage kind="error" id={ERROR_ID} nonce={nonce} className="mt-4">
          {error?.text}
        </LiveMessage>
      </div>

      {(index > 0 || canContinue) && (
        <div className="flex gap-3 border-t border-zinc-200 px-5 py-4 dark:border-zinc-800">
          {index > 0 && (
            <button type="button" className={secondaryButton} onClick={() => go(-1)}>
              Back
            </button>
          )}
          {canContinue && (
            <button type="submit" className={`${primaryButton} flex-1`} onClickCapture={ignoreDoubleClick}>
              Continue
            </button>
          )}
        </div>
      )}
    </form>
  );
}
