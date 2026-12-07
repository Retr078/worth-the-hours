import { hoursCost } from "./hours";
import { fail, ok, type Result } from "./result";
import { decisionInputSchema, decisionSchema } from "./schemas";
import type { Decision, Settings } from "./types";

/** What the user submits: the item and whether they bought or skipped it. */
export type DecisionInput = {
  title: string;
  priceMinor: number;
  currency: Decision["currency"];
  tagId: string;
  outcome: Decision["outcome"];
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
): Result<Decision> {
  const parsed = decisionInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid decision.");
  }
  const data = parsed.data;

  const rate = settings?.rates[data.currency];
  if (!rate) {
    return fail(`Set an hourly rate for ${data.currency} in Settings first.`);
  }

  const hours = hoursCost(
    { amountMinor: data.priceMinor, currency: data.currency },
    { amountMinor: rate.hourlyRateMinor, currency: data.currency },
  );
  if (!hours.ok) return hours;

  const decision = decisionSchema.safeParse({
    ...data,
    id,
    hourlyRateAtDecisionMinor: rate.hourlyRateMinor,
    hoursCost: hours.value,
    createdAt: now.toISOString(),
  });
  return decision.success
    ? ok(decision.data)
    : fail(decision.error.issues[0]?.message ?? "Invalid decision.");
}

/**
 * Applies an edit to a saved decision. The id and creation time never change.
 * The rate snapshot is kept while the currency stays the same, so correcting a
 * typo does not rewrite history; a new currency snapshots that currency's
 * current rate, since the old snapshot does not apply to it.
 */
export function rebuildDecision(
  existing: Decision,
  input: DecisionInput,
  settings: Settings | null,
): Result<Decision> {
  const parsed = decisionInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid decision.");
  }
  const data = parsed.data;

  let rateMinor: number;
  if (data.currency === existing.currency) {
    rateMinor = existing.hourlyRateAtDecisionMinor;
  } else {
    const rate = settings?.rates[data.currency];
    if (!rate) {
      return fail(`Set an hourly rate for ${data.currency} in Settings first.`);
    }
    rateMinor = rate.hourlyRateMinor;
  }

  const hours = hoursCost(
    { amountMinor: data.priceMinor, currency: data.currency },
    { amountMinor: rateMinor, currency: data.currency },
  );
  if (!hours.ok) return hours;

  // A follow-up describes the outcome it was given for, so changing the
  // outcome by hand drops it rather than leave the two disagreeing.
  const followUp = data.outcome === existing.outcome ? existing.followUp : undefined;

  const decision = decisionSchema.safeParse({
    ...existing,
    ...data,
    followUp,
    hourlyRateAtDecisionMinor: rateMinor,
    hoursCost: hours.value,
  });
  return decision.success
    ? ok(decision.data)
    : fail(decision.error.issues[0]?.message ?? "Invalid decision.");
}
