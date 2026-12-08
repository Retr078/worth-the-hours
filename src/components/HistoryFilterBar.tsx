"use client";

import { useRef } from "react";
import type { Currency } from "@/lib/currency";
import { isFiltering, NO_FILTERS, UNTAGGED, type HistoryFilters } from "@/lib/history-filter";
import type { Tag } from "@/lib/types";
import { fieldClass, labelClass, secondaryButton } from "./ui";

interface Props {
  filters: HistoryFilters;
  onChange: (filters: HistoryFilters) => void;
  tags: Tag[];
  hasUntagged: boolean;
  /** The currencies that appear in History. */
  currencies: Currency[];
  dateError: string | null;
  shown: number;
  total: number;
}

const DATE_ERROR_ID = "history-date-error";

/** Search box and filters above the History list. */
export function HistoryFilterBar({
  filters,
  onChange,
  tags,
  hasUntagged,
  currencies,
  dateError,
  shown,
  total,
}: Props) {
  const searchRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<HistoryFilters>) => onChange({ ...filters, ...patch });
  const active = isFiltering(filters);
  const dateProps = dateError
    ? { "aria-invalid": true, "aria-describedby": DATE_ERROR_ID }
    : {};

  const clear = () => {
    onChange(NO_FILTERS);
    // The button that had focus is about to disappear.
    searchRef.current?.focus();
  };

  return (
    <div role="search" aria-label="History" className="space-y-3">
      <div>
        <label htmlFor="history-search" className={labelClass}>
          Search by title
        </label>
        <input
          id="history-search"
          ref={searchRef}
          type="search"
          autoComplete="off"
          className={fieldClass}
          value={filters.text}
          onChange={(e) => set({ text: e.target.value })}
        />
      </div>

      <details>
        <summary className="cursor-pointer py-1 text-sm font-semibold">Filters</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="history-tag" className={labelClass}>
              Filter by tag
            </label>
            <select
              id="history-tag"
              className={fieldClass}
              value={filters.tagId}
              onChange={(e) => set({ tagId: e.target.value })}
            >
              <option value="">Any tag</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
              {hasUntagged && <option value={UNTAGGED}>Untagged</option>}
            </select>
          </div>
          <div>
            <label htmlFor="history-outcome" className={labelClass}>
              Filter by outcome
            </label>
            <select
              id="history-outcome"
              className={fieldClass}
              value={filters.outcome}
              onChange={(e) => set({ outcome: e.target.value as HistoryFilters["outcome"] })}
            >
              <option value="">Bought or skipped</option>
              <option value="buy">Bought</option>
              <option value="skip">Skipped</option>
            </select>
          </div>
          {currencies.length > 1 && (
            <div>
              <label htmlFor="history-currency" className={labelClass}>
                Filter by currency
              </label>
              <select
                id="history-currency"
                className={fieldClass}
                value={filters.currency}
                onChange={(e) => set({ currency: e.target.value as HistoryFilters["currency"] })}
              >
                <option value="">Any currency</option>
                {currencies.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="history-from" className={labelClass}>
              From
            </label>
            <input
              id="history-from"
              type="date"
              className={fieldClass}
              value={filters.from}
              onChange={(e) => set({ from: e.target.value })}
              {...dateProps}
            />
          </div>
          <div>
            <label htmlFor="history-to" className={labelClass}>
              To
            </label>
            <input
              id="history-to"
              type="date"
              className={fieldClass}
              value={filters.to}
              onChange={(e) => set({ to: e.target.value })}
              {...dateProps}
            />
          </div>
        </div>
      </details>

      {dateError && (
        <p id={DATE_ERROR_ID} role="alert" className="text-sm text-red-700 dark:text-red-400">
          {dateError} Dates are not being applied.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {/* Not role="status": the list already has one for saves and deletes. */}
        <p aria-live="polite" className="mr-auto text-sm">
          {active ? `Showing ${shown} of ${total} decisions.` : ""}
        </p>
        {active && (
          <button type="button" className={secondaryButton} onClick={clear}>
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
