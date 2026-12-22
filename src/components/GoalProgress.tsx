import { effectiveRate, hoursUnit, rateBasis } from "@/lib/bills";
import { goalEta, goalProgress, selectedGoal } from "@/lib/goal";
import { formatHours, hoursCost } from "@/lib/hours";
import { formatMoney } from "@/lib/money";
import type { Decision, Settings } from "@/lib/types";
import { goalDate, goalToday } from "./GoalImpact";
import { cardClass } from "./ui";

/** How far the active currency's goal has come. Nothing without a goal. */
export function GoalProgress({
  settings,
  decisions,
}: {
  settings: Settings | null;
  decisions: readonly Decision[];
}) {
  const currency = settings?.activeCurrency ?? "USD";
  const goal = selectedGoal(settings, currency);
  if (!goal) return null;

  const { savedMinor, leftMinor } = goalProgress(goal, currency, decisions);
  const rate = effectiveRate(settings, currency);
  const hours =
    rate.ok && leftMinor > 0
      ? hoursCost(
          { amountMinor: leftMinor, currency },
          { amountMinor: rate.value, currency },
        )
      : null;

  // The price only matters for the delay, which is not shown here.
  const eta = goalEta(leftMinor, goal.monthlyMinor, 1, goalToday(settings));
  const filled = Math.min(savedMinor, goal.targetMinor);
  const percent = Math.floor((filled * 100) / goal.targetMinor);

  return (
    <section aria-labelledby="goal-progress-heading" className={`${cardClass} space-y-2`}>
      <h2 id="goal-progress-heading" className="break-words text-lg font-semibold">
        Goal: {goal.name}
      </h2>
      <div
        role="progressbar"
        aria-labelledby="goal-progress-heading"
        aria-valuemin={0}
        aria-valuemax={goal.targetMinor}
        aria-valuenow={filled}
        aria-valuetext={`${percent}%`}
        className="h-3 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700"
      >
        <div className="h-full bg-emerald-600" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-sm">
        {`${formatMoney(savedMinor, currency)} of ${formatMoney(goal.targetMinor, currency)} skipped. `}
        {leftMinor === 0
          ? "Goal reached!"
          : `${formatMoney(leftMinor, currency)} to go${
              hours?.ok ? `, ${formatHours(hours.value)} ${hoursUnit(rateBasis(settings, currency))}` : ""
            }.`}
      </p>
      {eta.kind !== "reached" && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {eta.kind === "never"
            ? "No date: nothing is saved each month."
            : `At ${formatMoney(goal.monthlyMinor!, currency)} a month: ${goalDate(eta.date)}.`}
        </p>
      )}
    </section>
  );
}
