"use client";

import { useEffect, useId, useRef, useState } from "react";
import { browserTimeZone, dayKey, dayPartsOf } from "@/lib/calendar";
import { CURRENCIES, type Currency } from "@/lib/currency";
import type { DecisionInput } from "@/lib/decision";
import { formatMoneyInput, parseMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { Decision, Outcome, Tag } from "@/lib/types";
import { LiveMessage } from "./LiveMessage";
import { fieldClass, labelClass, primaryButton, secondaryButton } from "./ui";

/** Which input an error is about, so it can be marked invalid and linked. */
type ErrorField = "title" | "price" | "tag" | "date" | null;

interface Props {
  decision: Decision;
  tags: Tag[];
  /** Returns the outcome; the form stays open and shows the error when it fails. */
  onSave: (input: DecisionInput) => Result<Decision>;
  onCancel: () => void;
  /** The zone dates are counted in. Defaults to this browser's. */
  timeZone?: string;
}

/** Edits a saved decision in place. Presentational: the caller does the saving. */
export function DecisionEditForm({
  decision,
  tags,
  onSave,
  onCancel,
  timeZone = browserTimeZone(),
}: Props) {
  const uid = useId();
  const errorId = `${uid}-error`;
  const titleRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(decision.title);
  const [currency, setCurrency] = useState<Currency>(decision.currency);
  const [priceText, setPriceText] = useState(
    formatMoneyInput(decision.priceMinor, decision.currency),
  );
  const [tagId, setTagId] = useState(decision.tagId);
  const savedDate = dayKey(dayPartsOf(new Date(decision.createdAt), timeZone));
  const [date, setDate] = useState(savedDate);
  const [outcome, setOutcome] = useState<Outcome>(decision.outcome);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<ErrorField>(null);
  /** Bumped per message so an identical repeat is announced again. */
  const [nonce, setNonce] = useState(0);

  // Moving focus into the form tells keyboard and screen-reader users it opened.
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const showError = (text: string, field: ErrorField) => {
    setError(text);
    setErrorField(field);
    setNonce((n) => n + 1);
  };
  const fieldError = (field: ErrorField) =>
    error && errorField === field
      ? ({ "aria-invalid": true, "aria-describedby": errorId } as const)
      : {};

  const save = () => {
    const price = parseMoney(priceText, currency);
    if (!price.ok) {
      showError(price.error, "price");
      return;
    }
    const latest = dayKey(dayPartsOf(new Date(), timeZone));
    if (!date || date > latest) {
      showError(date ? "The date cannot be in the future." : "Enter a valid date.", "date");
      return;
    }
    const result = onSave({
      title,
      priceMinor: price.value,
      currency,
      tagId,
      outcome,
      ...(date !== savedDate ? { date } : {}),
    });
    if (!result.ok) {
      // The message is not field-specific, so point at the first invalid input.
      showError(result.error, !title.trim() ? "title" : !tagId ? "tag" : null);
    }
  };

  return (
    <form
      aria-label={`Edit ${decision.title}`}
      noValidate
      className="mt-3 space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel();
      }}
    >
      <div>
        <label htmlFor={`${uid}-title`} className={labelClass}>
          What is it?
        </label>
        <input
          id={`${uid}-title`}
          ref={titleRef}
          type="text"
          autoComplete="off"
          maxLength={120}
          className={fieldClass}
          value={title}
          {...fieldError("title")}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-currency`} className={labelClass}>
            Currency
          </label>
          <select
            id={`${uid}-currency`}
            className={fieldClass}
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
          >
            {CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${uid}-price`} className={labelClass}>
            Price ({currency})
          </label>
          <input
            id={`${uid}-price`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={fieldClass}
            value={priceText}
            {...fieldError("price")}
            onChange={(e) => setPriceText(e.target.value)}
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${uid}-tag`} className={labelClass}>
          Tag
        </label>
        <select
          id={`${uid}-tag`}
          className={fieldClass}
          value={tagId}
          {...fieldError("tag")}
          onChange={(e) => setTagId(e.target.value)}
        >
          <option value="">Choose a tag</option>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${uid}-date`} className={labelClass}>
          Date
        </label>
        <input
          id={`${uid}-date`}
          type="date"
          max={dayKey(dayPartsOf(new Date(), timeZone))}
          className={fieldClass}
          value={date}
          {...fieldError("date")}
          onChange={(ev) => setDate(ev.target.value)}
        />
      </div>

      <fieldset>
        <legend className={labelClass}>Outcome</legend>
        <div className="flex gap-6">
          {(
            [
              ["buy", "Bought"],
              ["skip", "Skipped"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2 text-base">
              <input
                type="radio"
                name={`${uid}-outcome`}
                className="size-5 accent-emerald-700"
                checked={outcome === value}
                onChange={() => setOutcome(value)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <LiveMessage kind="error" id={errorId} nonce={nonce}>
        {error}
      </LiveMessage>

      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={primaryButton}>
          Save changes
        </button>
      </div>
    </form>
  );
}
