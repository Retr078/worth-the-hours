import { dayKey, dayPartsOf } from "./calendar";
import type { Currency } from "./currency";
import type { Decision } from "./types";

/** The tag filter value for decisions whose tag no longer exists. */
export const UNTAGGED = "untagged";

/** What History is narrowed to. An empty string means "any". */
export interface HistoryFilters {
  text: string;
  tagId: string;
  outcome: "" | Decision["outcome"];
  currency: "" | Currency;
  /** "YYYY-MM-DD", both ends included. */
  from: string;
  to: string;
}

export const NO_FILTERS: HistoryFilters = {
  text: "",
  tagId: "",
  outcome: "",
  currency: "",
  from: "",
  to: "",
};

export const isFiltering = (filters: HistoryFilters): boolean =>
  Object.values(filters).some((value) => value.trim() !== "");

/**
 * The decisions that pass every filter, in the order given. A backwards date
 * range is reported and left out rather than silently matching nothing.
 */
export function filterHistory(
  decisions: readonly Decision[],
  filters: HistoryFilters,
  tagIds: ReadonlySet<string>,
  timeZone: string,
): { matches: Decision[]; dateError: string | null } {
  const { tagId, outcome, currency, from, to } = filters;
  const text = filters.text.trim().toLowerCase();
  const dateError = from && to && from > to ? "“From” must be on or before “To”." : null;
  const useDates = !dateError && Boolean(from || to);

  const matches = decisions.filter((d) => {
    if (text && !d.title.toLowerCase().includes(text)) return false;
    if (tagId === UNTAGGED ? tagIds.has(d.tagId) : tagId && d.tagId !== tagId) return false;
    if (outcome && d.outcome !== outcome) return false;
    if (currency && d.currency !== currency) return false;
    if (!useDates) return true;
    const day = dayKey(dayPartsOf(new Date(d.createdAt), timeZone));
    return (!from || day >= from) && (!to || day <= to);
  });

  return { matches, dateError };
}
