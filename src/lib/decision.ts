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
