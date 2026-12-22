import type { Currency } from "@/lib/currency";
import { goalEta, formatDelay, goalProgress, selectedGoal } from "@/lib/goal";
import { timeZoneFor } from "@/lib/settings";
import { dayPartsOf } from "@/lib/calendar";
import type { Decision, Settings } from "@/lib/types";

/**
 * The user's today, at midday UTC. Counting days from it keeps goal dates clear
 * of clock changes.
 */
export function goalToday(settings: Settings | null): Date {
  const { year, month, day } = dayPartsOf(new Date(), timeZoneFor(settings));
  return new Date(Date.UTC(year, month, day, 12));
}

/** "Mar 3, 2027", for a date counted from `goalToday`. */
export function goalDate(date: Date | null): string {
  if (!date) return "more than 100 years away";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** What buying at this price does to the selected goal. Collapsed until asked. */
export function GoalImpact({
  settings,
  decisions,
  currency,
  priceMinor,
}: {
  settings: Settings | null;
  decisions: readonly Decision[];
  currency: Currency;
  priceMinor: number;
}) {
  const goal = selectedGoal(settings, currency);
  if (!goal) return null;
  const { leftMinor } = goalProgress(goal, currency, decisions);
  const eta = goalEta(leftMinor, goal.monthlyMinor, priceMinor, goalToday(settings));

  return (
    <details className="mt-1 text-sm">
      <summary className="cursor-pointer py-2 font-semibold">See the full picture</summary>
      <p className="break-words">
        {`${goal.name}: `}
        {eta.kind === "reached"
          ? "reached."
          : eta.kind === "never"
            ? "never, with nothing saved each month. Add a monthly amount in Settings."
            : `${goalDate(eta.date)} → ${goalDate(eta.dateWith)} if you buy this (${formatDelay(eta.delayDays)} later).`}
      </p>
    </details>
  );
}
