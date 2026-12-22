"use client";

import Link from "next/link";
import { useCallback, useState, type CSSProperties } from "react";
import { effectiveRate, hoursUnit, otherRate, rateBasis } from "@/lib/bills";
import { dayKey, dayPartsOf } from "@/lib/calendar";
import { timeZoneFor } from "@/lib/settings";
import { CURRENCIES, type Currency } from "@/lib/currency";
import type { DecisionInput } from "@/lib/decision";
import { formatHours, hoursCost } from "@/lib/hours";
import { goalProgress, selectedGoal } from "@/lib/goal";
import { formatMoney, parseMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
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
import { DecisionEffect, type Effect } from "./DecisionEffect";
import { GoalImpact } from "./GoalImpact";
import { LiveMessage } from "./LiveMessage";
import {
  buyButton,
  cardClass,
  fieldClass,
  labelClass,
  secondaryButton,
  successButton,
  waitButton,
} from "./ui";

const ERROR_ID = "decision-error";
const PREVIEW_ID = "price-preview";

const SUFFIX: Record<RateBasis, string> = {
  standard: "",
  net: " true net",
  disposable: " after bills",
};

/** Which input an error is about, so it can be marked invalid and linked. */
type ErrorField = "title" | "price" | "tag" | "new-tag" | "date" | null;

interface Props {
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

export function DecisionForm({
  settings,
  tags,
  decisions = [],
  onRecord,
  onWait,
  onAddTag,
  onChangeCurrency,
}: Props) {
  const [title, setTitle] = useState("");
  const [priceText, setPriceText] = useState("");
  const [tagId, setTagId] = useState("");
  const [newTag, setNewTag] = useState("");
  const [waitHours, setWaitHours] = useState<WaitHours>(DEFAULT_WAIT_HOURS);
  /** null until touched, meaning today; "" while cleared or incomplete. */
  const [date, setDate] = useState<string | null>(null);
  const [context, setContext] = useState<Context | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<ErrorField>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  /** Bumped for every message so one identical to the last is announced again. */
  const [nonce, setNonce] = useState(0);
  /** The animation for the choice just saved. */
  const [effect, setEffect] = useState<(Effect & { id: number }) | null>(null);
  const endEffect = useCallback(() => setEffect(null), []);
  const play = (next: Effect) => setEffect((last) => ({ ...next, id: (last?.id ?? 0) + 1 }));

  const currency = settings?.activeCurrency ?? "USD";
  const rate = effectiveRate(settings, currency);

  const showError = (text: string, field: ErrorField = null) => {
    setError(text);
    setErrorField(field);
    setNonce((n) => n + 1);
  };
  const clearError = () => {
    setError(null);
    setErrorField(null);
  };
  /** aria attributes that tie a field to the error message about it. */
  const fieldError = (field: ErrorField) =>
    error && errorField === field
      ? ({ "aria-invalid": true, "aria-describedby": ERROR_ID } as const)
      : {};

  const changeCurrency = (next: Currency) => {
    const result = onChangeCurrency(next);
    if (result.ok) clearError();
    else showError(result.error);
    setConfirmation(null);
    // An amount typed for one currency means something else in another.
    setPriceText("");
  };

  const currencyPicker = (
    <div>
      <label htmlFor="currency" className={labelClass}>
        Currency
      </label>
      <select
        id="currency"
        className={fieldClass}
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
  );

  if (!rate.ok) {
    return (
      <div className={`${cardClass} space-y-4`}>
        {currencyPicker}
        <LiveMessage kind="error">{error}</LiveMessage>
        <p>
          {settings?.rates[currency]
            ? rate.error
            : `Set your hourly rate for ${currency} to start. You can enter it directly or work it out from your monthly income.`}
        </p>
        <Link
          href="/settings"
          className="font-semibold text-emerald-700 underline dark:text-emerald-400"
        >
          Go to Settings
        </Link>
      </div>
    );
  }

  const basis = rateBasis(settings, currency);
  const price = parseMoney(priceText, currency);
  const hoursAt = (rateMinor: number) =>
    price.ok
      ? hoursCost(
          { amountMinor: price.value, currency },
          { amountMinor: rateMinor, currency },
        )
      : null;
  const hours = hoursAt(rate.value);
  const second = otherRate(settings, currency);
  const secondHours = second ? hoursAt(second.rateMinor) : null;

  // The preview is read with the field rather than announced on every keystroke.
  const priceDescribedBy = [
    error && errorField === "price" ? ERROR_ID : null,
    hours?.ok ? PREVIEW_ID : null,
  ]
    .filter(Boolean)
    .join(" ");

  const edit = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    clearError();
    setConfirmation(null);
  };

  const today = dayKey(dayPartsOf(new Date(), timeZoneFor(settings)));

  // The error text is not field-specific, so point at the first invalid input.
  const rejected = (message: string, priceMinor: number) => {
    const field: ErrorField = !title.trim()
      ? "title"
      : priceMinor <= 0
        ? "price"
        : !tagId
          ? "tag"
          : null;
    showError(message, field);
  };

  const reset = () => {
    clearError();
    setTitle("");
    setPriceText("");
    // So the next purchase is not backdated by accident.
    setDate(null);
    setContext(undefined);
  };

  const decide = (outcome: Outcome) => {
    setConfirmation(null);
    if (!price.ok) {
      showError(price.error, "price");
      return;
    }
    if (date === "" || (date && date > today)) {
      showError(date ? "The date cannot be in the future." : "Enter a valid date.", "date");
      return;
    }
    const result = onRecord({
      title,
      priceMinor: price.value,
      currency,
      tagId,
      outcome,
      ...(date ? { date } : {}),
      ...(context ? { context } : {}),
    });
    if (!result.ok) return rejected(result.error, price.value);

    const { title: savedTitle, priceMinor, hoursCost: spentHours } = result.value;
    const amount = `${formatMoney(priceMinor, currency)} (${formatHours(spentHours)} ${hoursUnit(basis)})`;
    setConfirmation(
      outcome === "skip"
        ? `Skipped “${savedTitle}”. You saved ${amount}.`
        : `Bought “${savedTitle}”. You spent ${amount}.`,
    );
    setNonce((n) => n + 1);
    play({ kind: outcome, hours: spentHours, goal: outcome === "skip" ? goalFill(priceMinor) : undefined });
    reset();
  };

  /** The selected goal before and after `skippedMinor` more, as fractions. */
  const goalFill = (skippedMinor: number): Effect["goal"] => {
    const goal = selectedGoal(settings, currency);
    if (!goal) return undefined;
    const { savedMinor } = goalProgress(goal, currency, decisions);
    const part = (minor: number) => Math.min(1, minor / goal.targetMinor);
    return { name: goal.name, from: part(savedMinor), to: part(savedMinor + skippedMinor) };
  };

  const wait = () => {
    setConfirmation(null);
    if (!price.ok) {
      showError(price.error, "price");
      return;
    }
    if (date !== null && date !== today) {
      showError("Wait is for things you have not bought yet. Set the date to today.", "date");
      return;
    }
    const result = onWait(
      {
        title,
        priceMinor: price.value,
        currency,
        tagId,
        ...(context ? { context } : {}),
      },
      waitHours,
    );
    if (!result.ok) return rejected(result.error, price.value);
    setConfirmation(`Waiting on “${result.value.title}”. We’ll ask again in ${waitLabel(waitHours)}.`);
    setNonce((n) => n + 1);
    play({ kind: "wait", hours: hours?.ok ? hours.value : 0, waitHours });
    reset();
  };

  const addTag = () => {
    const result = onAddTag(newTag);
    if (!result.ok) {
      showError(result.error, "new-tag");
      return;
    }
    setTagId(result.value.id);
    setNewTag("");
    clearError();
  };

  return (
    <form
      onSubmit={(event) => event.preventDefault()}
      className={`${cardClass} space-y-5`}
      noValidate
    >
      {currencyPicker}

      <div>
        <label htmlFor="title" className={labelClass}>
          What is it?
        </label>
        <input
          id="title"
          type="text"
          autoComplete="off"
          maxLength={120}
          className={fieldClass}
          value={title}
          {...fieldError("title")}
          onChange={(e) => edit(setTitle)(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="price" className={labelClass}>
          Price ({currency})
        </label>
        <input
          id="price"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={fieldClass}
          value={priceText}
          {...fieldError("price")}
          aria-describedby={priceDescribedBy || undefined}
          onChange={(e) => edit(setPriceText)(e.target.value)}
        />
        <div id={PREVIEW_ID}>
          {hours?.ok && (
            <div className="mt-2 rounded-2xl bg-ticket p-4 text-white">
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
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {formatHours(secondHours.value)} {hoursUnit(second.basis)}
              {SUFFIX[second.basis] && ` (${SUFFIX[second.basis].trim()})`}
            </p>
          )}
        </div>
        {/* Outside the described region, so typing does not read it all out. */}
        {price.ok && (
          <GoalImpact
            settings={settings}
            decisions={decisions}
            currency={currency}
            priceMinor={price.value}
          />
        )}
      </div>

      <div>
        <label htmlFor="tag" className={labelClass}>
          Tag
        </label>
        <select
          id="tag"
          className={fieldClass}
          value={tagId}
          {...fieldError("tag")}
          onChange={(e) => edit(setTagId)(e.target.value)}
        >
          <option value="">Choose a tag</option>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </select>
        <div className="mt-3 flex items-end gap-2">
          <div className="flex-1">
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
              onChange={(e) => setNewTag(e.target.value)}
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
      </div>

      <div>
        <label htmlFor="date" className={labelClass}>
          Date
        </label>
        <input
          id="date"
          type="date"
          max={today}
          className={fieldClass}
          value={date ?? today}
          {...fieldError("date")}
          onChange={(e) => edit(setDate)(e.target.value)}
        />
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Change this to log an earlier purchase. Your current rate is used.
        </p>
      </div>

      <ContextPicker value={context} onChange={edit(setContext)} />

      <LiveMessage kind="error" id={ERROR_ID} nonce={nonce}>
        {error}
      </LiveMessage>
      <LiveMessage kind="status" nonce={nonce}>
        {confirmation}
      </LiveMessage>

      <div className="grid grid-cols-3 gap-3">
        <button type="button" className={buyButton} onClick={() => decide("buy")}>
          Buy
        </button>
        <button type="button" className={successButton} onClick={() => decide("skip")}>
          Skip
        </button>
        <button type="button" className={waitButton} onClick={wait}>
          Wait
        </button>
      </div>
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
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Buy records what you spend. Skip records what you save. Wait asks
        again after the time set in “Wait for”.
      </p>
      {effect && <DecisionEffect key={effect.id} effect={effect} onDone={endEffect} />}
    </form>
  );
}
