import type { Currency } from "./currency";
import { parseMoney } from "./money";
import { fail, ok, type Result } from "./result";
import { FIRST_GOAL_ID, goalSchema } from "./schemas";
import type { Decision, Goal, Settings } from "./types";

const DAYS_PER_MONTH = 365.25 / 12;
/** A date further off than this means nothing, and very large ones overflow. */
const MAX_DAYS = 36_525;
const MS_PER_DAY = 86_400_000;

export interface GoalFormValues {
  id: string;
  name: string;
  amountText: string;
  /** "" means nothing is put aside each month. */
  monthlyText: string;
  /** Set when changing a goal, so a removed one is not added back. */
  editing?: boolean;
}

export const goalsFor = (settings: Settings | null, currency: Currency): Goal[] =>
  settings?.goals?.[currency]?.items ?? [];

export function selectedGoal(settings: Settings | null, currency: Currency): Goal | undefined {
  const list = settings?.goals?.[currency];
  return list?.items.find((goal) => goal.id === list.selectedId);
}

/**
 * New settings with the goal added, or replaced when its id is already there.
 * Editing keeps the start date, so a correction does not lose the progress made.
 * The first goal in a currency is selected.
 */
export function withGoal(
  settings: Settings,
  currency: Currency,
  values: GoalFormValues,
  now: Date,
): Result<Settings> {
  const target = parseMoney(values.amountText, currency);
  if (!target.ok) return target;
  let monthlyMinor: number | undefined;
  if (values.monthlyText.trim() !== "") {
    const monthly = parseMoney(values.monthlyText, currency);
    if (!monthly.ok) return fail(`Saved each month: ${monthly.error}`);
    monthlyMinor = monthly.value;
  }

  const items = goalsFor(settings, currency);
  const existing = items.find((goal) => goal.id === values.id);
  if (values.editing && !existing) return fail("That goal no longer exists.");
  const parsed = goalSchema.safeParse({
    id: values.id,
    name: values.name,
    targetMinor: target.value,
    ...(monthlyMinor ? { monthlyMinor } : {}),
    since: existing?.since ?? now.toISOString(),
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid goal.");

  const list = {
    selectedId: settings.goals?.[currency]?.selectedId ?? parsed.data.id,
    items: existing
      ? items.map((goal) => (goal.id === parsed.data.id ? parsed.data : goal))
      : [...items, parsed.data],
  };
  return ok({ ...settings, goals: { ...settings.goals, [currency]: list } });
}

export function withSelectedGoal(
  settings: Settings,
  currency: Currency,
  id: string,
): Result<Settings> {
  const items = goalsFor(settings, currency);
  if (!items.some((goal) => goal.id === id)) return fail("That goal no longer exists.");
  return ok({ ...settings, goals: { ...settings.goals, [currency]: { selectedId: id, items } } });
}

export function withoutGoal(settings: Settings, currency: Currency, id: string): Settings {
  const items = goalsFor(settings, currency).filter((goal) => goal.id !== id);
  const goals = { ...settings.goals };
  if (items.length === 0) {
    delete goals[currency];
  } else {
    const selected = goals[currency]?.selectedId;
    goals[currency] = {
      selectedId: items.some((goal) => goal.id === selected) ? selected! : items[0].id,
      items,
    };
  }
  return { ...settings, goals };
}

/**
 * Skips count toward the goal that was selected when they were made, so the same
 * money is never counted twice. Decisions from before there were several goals
 * name none, and belong to the goal that existed then.
 */
export function goalProgress(goal: Goal, currency: Currency, decisions: readonly Decision[]) {
  const since = Date.parse(goal.since);
  const savedMinor = decisions
    .filter(
      (d) =>
        d.outcome === "skip" &&
        d.currency === currency &&
        (d.goalId ?? FIRST_GOAL_ID) === goal.id &&
        Date.parse(d.createdAt) >= since,
    )
    .reduce((sum, d) => sum + d.priceMinor, 0);
  return { savedMinor, leftMinor: Math.max(0, goal.targetMinor - savedMinor) };
}

export type GoalEta =
  | { kind: "reached" }
  | { kind: "never" }
  /** The dates are null when more than a century away. */
  | { kind: "dated"; date: Date | null; dateWith: Date | null; delayDays: number };

const daysToSave = (minor: number, monthlyMinor: number) =>
  Math.max(1, Math.round((minor / monthlyMinor) * DAYS_PER_MONTH));

/** When the goal is reached at the monthly amount, with and without a purchase. */
export function goalEta(
  leftMinor: number,
  monthlyMinor: number | undefined,
  priceMinor: number,
  now: Date,
): GoalEta {
  if (leftMinor <= 0) return { kind: "reached" };
  if (!monthlyMinor) return { kind: "never" };
  const days = daysToSave(leftMinor, monthlyMinor);
  const delayDays = daysToSave(priceMinor, monthlyMinor);
  const after = (n: number) =>
    n > MAX_DAYS ? null : new Date(now.getTime() + n * MS_PER_DAY);
  return { kind: "dated", date: after(days), dateWith: after(days + delayDays), delayDays };
}

/** "1 day", "13 days", "2 weeks". */
export function formatDelay(days: number): string {
  if (days > MAX_DAYS) return "over 100 years";
  if (days < 14) return days === 1 ? "1 day" : `${days} days`;
  return `${Math.round(days / 7)} weeks`;
}

/**
 * Answers how far a price sets back a goal: the selected one, or the one with
 * `goalId`. Each goal's progress is worked out once, however many prices follow.
 */
export function delayLookup(settings: Settings | null, decisions: readonly Decision[]) {
  const reached = new Map<string, boolean>();
  return (
    currency: Currency,
    priceMinor: number,
    goalId?: string,
  ): { goal: string; delay: string } | null => {
    const goal = goalId
      ? goalsFor(settings, currency).find((g) => g.id === goalId)
      : selectedGoal(settings, currency);
    if (!goal?.monthlyMinor) return null;
    const key = `${currency}:${goal.id}`;
    if (!reached.has(key)) {
      reached.set(key, goalProgress(goal, currency, decisions).leftMinor === 0);
    }
    return reached.get(key)
      ? null
      : { goal: goal.name, delay: formatDelay(daysToSave(priceMinor, goal.monthlyMinor)) };
  };
}

/** How far a price sets back the selected goal, when that can be said. */
export const delayText = (
  settings: Settings | null,
  decisions: readonly Decision[],
  currency: Currency,
  priceMinor: number,
) => delayLookup(settings, decisions)(currency, priceMinor);
