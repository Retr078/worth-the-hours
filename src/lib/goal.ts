import type { Currency } from "./currency";
import { parseMoney } from "./money";
import { fail, ok, type Result } from "./result";
import { goalSchema } from "./schemas";
import type { Decision, Goal, Settings } from "./types";

/**
 * New settings with this currency's goal set. Editing keeps the start date, so
 * correcting a name or amount does not lose the progress made.
 */
export function withGoal(
  settings: Settings,
  currency: Currency,
  name: string,
  amountText: string,
  now: Date,
): Result<Settings> {
  const amount = parseMoney(amountText, currency);
  if (!amount.ok) return amount;
  const parsed = goalSchema.safeParse({
    name,
    targetMinor: amount.value,
    since: settings.goals?.[currency]?.since ?? now.toISOString(),
  });
  return parsed.success
    ? ok({ ...settings, goals: { ...settings.goals, [currency]: parsed.data } })
    : fail(parsed.error.issues[0]?.message ?? "Invalid goal.");
}

export function withoutGoal(settings: Settings, currency: Currency): Settings {
  const goals = { ...settings.goals };
  delete goals[currency];
  return { ...settings, goals };
}

export function goalProgress(goal: Goal, currency: Currency, decisions: readonly Decision[]) {
  const since = Date.parse(goal.since);
  const savedMinor = decisions
    .filter(
      (d) => d.outcome === "skip" && d.currency === currency && Date.parse(d.createdAt) >= since,
    )
    .reduce((sum, d) => sum + d.priceMinor, 0);
  return { savedMinor, leftMinor: Math.max(0, goal.targetMinor - savedMinor) };
}
