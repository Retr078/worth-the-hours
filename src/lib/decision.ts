import { billsFor, effectiveRate } from "./bills";
import { dayKey, dayPartsOf } from "./calendar";
import { timestampFor } from "./decision-date";
import { hoursCost } from "./hours";
import { timeZoneFor } from "./settings";
import { fail, ok, type Result } from "./result";
import { decisionInputSchema, decisionSchema } from "./schemas";
import type { Context, Decision, Settings } from "./types";

/** What the user submits: the item and whether they bought or skipped it. */
export type DecisionInput = {
  title: string;
  priceMinor: number;
  currency: Decision["currency"];
  tagId: string;
  outcome: Decision["outcome"];
  /** "YYYY-MM-DD" in the user's time zone. Left out means unchanged, or today. */
  date?: string;
  /** Left out means none, or unchanged when editing. */
  context?: Context;
};

/**
 * Turns a submission into a saved-ready Decision. The hourly rate for the
 * decision's currency is snapshotted so later rate edits never change history.
 */
export function buildDecision(
  input: DecisionInput,
  settings: Settings | null,
  now: Date,
  id: string,
  /** When the item was first logged, if that was before `now`. */
  loggedAt: string = now.toISOString(),
): Result<Decision> {
  const parsed = decisionInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid decision.");
  }
  const data = parsed.data;

  const rate = effectiveRate(settings, data.currency);
  if (!rate.ok) return rate;

  const hours = hoursCost(
    { amountMinor: data.priceMinor, currency: data.currency },
    { amountMinor: rate.value, currency: data.currency },
  );
  if (!hours.ok) return hours;

  const createdAt = timestampFor(input.date, now, timeZoneFor(settings));
  if (!createdAt.ok) return createdAt;

  const decision = decisionSchema.safeParse({
    ...data,
    id,
    hourlyRateAtDecisionMinor: rate.value,
    hoursCost: hours.value,
    rateBasis: billsFor(settings, data.currency).length ? "settled" : undefined,
    createdAt: createdAt.value,
    loggedAt,
    goalId: settings?.goals?.[data.currency]?.selectedId,
  });
  return decision.success
    ? ok(decision.data)
    : fail(decision.error.issues[0]?.message ?? "Invalid decision.");
}

/**
 * Applies an edit to a saved decision. The id never changes.
 * The rate snapshot is kept while the currency stays the same, so correcting a
 * typo does not rewrite history; a new currency snapshots that currency's
 * current rate, since the old snapshot does not apply to it.
 */
export function rebuildDecision(
  existing: Decision,
  input: DecisionInput,
  settings: Settings | null,
  now: Date = new Date(),
): Result<Decision> {
  const parsed = decisionInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid decision.");
  }
  const data = parsed.data;

  let rateMinor: number;
  let rateBasis = existing.rateBasis;
  let goalId = existing.goalId;
  if (data.currency === existing.currency) {
    rateMinor = existing.hourlyRateAtDecisionMinor;
  } else {
    const rate = effectiveRate(settings, data.currency);
    if (!rate.ok) return rate;
    rateMinor = rate.value;
    rateBasis = billsFor(settings, data.currency).length ? "settled" : undefined;
    // Goals belong to a currency, so the old one no longer applies.
    goalId = settings?.goals?.[data.currency]?.selectedId;
  }

  const hours = hoursCost(
    { amountMinor: data.priceMinor, currency: data.currency },
    { amountMinor: rateMinor, currency: data.currency },
  );
  if (!hours.ok) return hours;

  // The exact time is kept unless the day itself is changed.
  const zone = timeZoneFor(settings);
  let createdAt = existing.createdAt;
  if (input.date && input.date !== dayKey(dayPartsOf(new Date(createdAt), zone))) {
    const moved = timestampFor(input.date, now, zone);
    if (!moved.ok) return moved;
    createdAt = moved.value;
  }

  // A follow-up describes the outcome it was given for, so changing the
  // outcome by hand drops it rather than leave the two disagreeing.
  const followUp = data.outcome === existing.outcome ? existing.followUp : undefined;

  const decision = decisionSchema.safeParse({
    ...existing,
    ...data,
    createdAt,
    goalId,
    followUp,
    rateBasis,
    hourlyRateAtDecisionMinor: rateMinor,
    hoursCost: hours.value,
  });
  return decision.success
    ? ok(decision.data)
    : fail(decision.error.issues[0]?.message ?? "Invalid decision.");
}
