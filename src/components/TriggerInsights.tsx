import { contextRates, heatmap, topTriggers, TIME_BLOCKS, unlockStatus, WEEKDAYS, MIN_ENTRIES, MIN_GROUP } from "@/lib/triggers";
import type { Decision } from "@/lib/types";
import { cardClass } from "./ui";

interface Props {
  decisions: Decision[];
  /** The zone hours and weekdays are read in. */
  timeZone: string;
}

/** Five fixed shades, so the text on each keeps enough contrast in both themes. */
const SHADES = [
  "",
  "bg-emerald-100 dark:bg-emerald-950",
  "bg-emerald-200 dark:bg-emerald-900",
  "bg-emerald-300 dark:bg-emerald-800",
  "bg-emerald-400 dark:bg-emerald-700",
] as const;

const shade = (total: number, max: number) =>
  total === 0 || max === 0 ? 0 : Math.max(1, Math.ceil((total / max) * 4));

/** Rounded once; the bought share is the remainder, so the two always total 100. */
const skippedPercent = (rate: number) => Math.round(rate * 100);

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/** When and in what situations items were considered. Describes patterns, never causes. */
export function TriggerInsights({ decisions, timeZone }: Props) {
  const status = unlockStatus(decisions, timeZone);

  if (!status.unlocked) {
    return (
      <section aria-labelledby="triggers-heading" className={`${cardClass} space-y-2`}>
        <h2 id="triggers-heading" className="text-lg font-semibold">
          Patterns in when you buy
        </h2>
        <p>
          Patterns unlock after {MIN_ENTRIES} entries with a logging time, so they rest on enough
          data. You have {status.count}; {status.needed} more {plural(status.needed, "entry", "entries")} to
          go. Backdated entries, and ones saved before logging times were recorded, do not count.
        </p>
      </section>
    );
  }

  const grid = heatmap(decisions, timeZone);
  const rates = contextRates(decisions);
  const triggers = topTriggers(decisions);

  return (
    <section aria-labelledby="triggers-heading" className="space-y-5">
      <div className="space-y-1">
        <h2 id="triggers-heading" className="text-lg font-semibold">
          Patterns in when you buy
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          These are patterns in your own entries, not causes. They cover all your history, whatever
          period is chosen above.
        </p>
      </div>

      <div className={`${cardClass} space-y-3`}>
        <div
          role="region"
          aria-label="Heatmap by time of day and weekday"
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[32rem] border-separate border-spacing-1 text-center text-sm">
            <caption className="pb-2 text-left font-medium">
              When you first considered items, by time of day and weekday
            </caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Time of day</span>
                </th>
                {WEEKDAYS.map((day) => (
                  <th key={day} scope="col" className="font-medium">
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TIME_BLOCKS.map((block, row) => (
                <tr key={block.id}>
                  <th scope="row" className="pr-2 text-left font-normal">
                    {block.label} <span className="text-zinc-600 dark:text-zinc-400">{block.hours}</span>
                  </th>
                  {grid.cells[row].map((cell, column) => (
                    <td
                      key={WEEKDAYS[column]}
                      className={`rounded py-2 tabular-nums text-zinc-900 dark:text-white ${SHADES[shade(cell.total, grid.maxTotal)]}`}
                    >
                      {cell.total}
                      <span className="sr-only">
                        {" "}
                        {plural(cell.total, "entry", "entries")}, {cell.bought} bought
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Each cell counts the items you considered then, {grid.total} in all. Backdated entries are
          left out. Stronger colour means more.
        </p>
      </div>

      <div className={`${cardClass} space-y-3`}>
        {rates.length === 0 ? (
          <p>
            No context has {MIN_GROUP} entries yet. Tap context chips when you log an item and
            skip and buy rates will appear here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="pb-2 font-medium">Skip and buy rates by context</caption>
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-700">
                  <th scope="col" className="py-1 pr-4 font-medium">Context</th>
                  <th scope="col" className="py-1 pr-4 text-right font-medium">Entries</th>
                  <th scope="col" className="py-1 pr-4 text-right font-medium">Skipped</th>
                  <th scope="col" className="py-1 text-right font-medium">Bought</th>
                </tr>
              </thead>
              <tbody>
                {rates.map((row) => (
                  <tr key={`${row.key}:${row.value}`} className="border-b border-zinc-100 dark:border-zinc-800">
                    <th scope="row" className="py-1 pr-4 font-normal">
                      {row.label} <span className="text-zinc-600 dark:text-zinc-400">({row.group})</span>
                    </th>
                    <td className="py-1 pr-4 text-right tabular-nums">{row.total}</td>
                    <td className="py-1 pr-4 text-right tabular-nums">{skippedPercent(row.skipRate)}%</td>
                    <td className="py-1 text-right tabular-nums">{100 - skippedPercent(row.skipRate)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {triggers.length > 0 && (
        <div className={`${cardClass} space-y-2`}>
          <h3 id="triggers-list" className="font-semibold">
            Came with the most purchases
          </h3>
          <ul aria-labelledby="triggers-list" className="space-y-1">
            {triggers.map((trigger) => (
              <li key={`${trigger.key}:${trigger.value}`}>
                <span className="font-medium">{trigger.label}</span>{" "}
                <span className="text-zinc-600 dark:text-zinc-400">({trigger.group})</span>:{" "}
                {trigger.bought} of {trigger.total} {plural(trigger.total, "entry", "entries")} ended in a
                purchase
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
