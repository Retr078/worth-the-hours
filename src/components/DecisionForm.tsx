"use client";

import Link from "next/link";
import { useState } from "react";
import { CURRENCIES, type Currency } from "@/lib/currency";
import type { DecisionInput } from "@/lib/decision";
import { formatHours, hoursCost } from "@/lib/hours";
import { formatMoney, parseMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { Decision, Outcome, Settings, Tag } from "@/lib/types";
import {
  cardClass,
  errorClass,
  fieldClass,
  labelClass,
  secondaryButton,
  successButton,
  primaryButton,
  successClass,
} from "./ui";

interface Props {
  settings: Settings | null;
  tags: Tag[];
  onRecord: (input: DecisionInput) => Result<Decision>;
  onAddTag: (name: string) => Result<Tag>;
  /** Remembers the chosen currency for next time. */
  onChangeCurrency: (currency: Currency) => Result<Settings>;
}

export function DecisionForm({
  settings,
  tags,
  onRecord,
  onAddTag,
  onChangeCurrency,
}: Props) {
  const [title, setTitle] = useState("");
  const [priceText, setPriceText] = useState("");
  const [tagId, setTagId] = useState("");
  const [newTag, setNewTag] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const currency = settings?.activeCurrency ?? "USD";
  const rate = settings?.rates[currency];

  const changeCurrency = (next: Currency) => {
    const result = onChangeCurrency(next);
    setError(result.ok ? null : result.error);
    setConfirmation(null);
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

  if (!rate) {
    return (
      <div className={`${cardClass} space-y-4`}>
        {currencyPicker}
        {error && (
          <p role="alert" className={errorClass}>
            {error}
          </p>
        )}
        <p>
          Set your hourly rate for {currency} to start. You can enter it directly or
          work it out from your monthly income.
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

  const price = parseMoney(priceText, currency);
  const hours = price.ok
    ? hoursCost(
        { amountMinor: price.value, currency },
        { amountMinor: rate.hourlyRateMinor, currency },
      )
    : null;

  const edit = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setError(null);
    setConfirmation(null);
  };

  const decide = (outcome: Outcome) => {
    setConfirmation(null);
    if (!price.ok) {
      setError(price.error);
      return;
    }
    const result = onRecord({
      title,
      priceMinor: price.value,
      currency,
      tagId,
      outcome,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }

    const { title: savedTitle, priceMinor, hoursCost: spentHours } = result.value;
    const amount = `${formatMoney(priceMinor, currency)} (${formatHours(spentHours)} of work)`;
    setConfirmation(
      outcome === "skip"
        ? `Skipped “${savedTitle}”. You saved ${amount}.`
        : `Bought “${savedTitle}”. You spent ${amount}.`,
    );
    setError(null);
    setTitle("");
    setPriceText("");
  };

  const addTag = () => {
    const result = onAddTag(newTag);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setTagId(result.value.id);
    setNewTag("");
    setError(null);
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
          onChange={(e) => edit(setPriceText)(e.target.value)}
        />
        {hours?.ok && (
          <p role="status" className="mt-2 text-lg font-semibold">
            {formatHours(hours.value)} of work
            <span className="ml-2 text-sm font-normal text-zinc-600 dark:text-zinc-400">
              at {formatMoney(rate.hourlyRateMinor, currency)}/hour
            </span>
          </p>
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

      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}
      {confirmation && (
        <p role="status" className={successClass}>
          {confirmation}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={primaryButton} onClick={() => decide("buy")}>
          Buy
        </button>
        <button type="button" className={successButton} onClick={() => decide("skip")}>
          Skip
        </button>
      </div>
    </form>
  );
}
