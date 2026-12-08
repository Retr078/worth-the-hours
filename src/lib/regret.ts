import { filterByRange, lastDaysRange, type Summary } from "./analytics";
import type { Currency } from "./currency";
import { summaryFor } from "./insights";
import type { Decision, Tag } from "./types";

export interface RegretCount {
  regretted: number;
  /** Purchases the user has said were worth it or not. */
  answered: number;
}

export interface RegretStats extends RegretCount {
  /** Highest share of regret first, then the most answers. */
  byTag: (RegretCount & { tagId: string; name: string })[];
}

/** Counts purchases, not money, so currencies need no separating here. */
export function regretStats(decisions: readonly Decision[], tags: readonly Tag[]): RegretStats {
  const names = new Map(tags.map((t) => [t.id, t.name]));
  const counts = new Map<string, RegretCount>();
  for (const { tagId, followUp } of decisions) {
    // "Bought anyway" says what happened, not whether it was worth it.
    if (followUp?.choice !== "regret" && followUp?.choice !== "worth-it") continue;
    const current = counts.get(tagId) ?? { regretted: 0, answered: 0 };
    counts.set(tagId, {
      regretted: current.regretted + (followUp.choice === "regret" ? 1 : 0),
      answered: current.answered + 1,
    });
  }
  const byTag = [...counts]
    .map(([tagId, count]) => ({ tagId, name: names.get(tagId) ?? "Untagged", ...count }))
    .sort((a, b) => b.regretted / b.answered - a.regretted / a.answered || b.answered - a.answered);
  return {
    regretted: byTag.reduce((sum, t) => sum + t.regretted, 0),
    answered: byTag.reduce((sum, t) => sum + t.answered, 0),
    byTag,
  };
}

/** Spent and saved in one currency over the last 7 calendar days, today included. */
export function weekSummary(
  decisions: readonly Decision[],
  currency: Currency,
  now: Date,
  timeZone: string,
): Summary {
  return summaryFor(filterByRange(decisions, lastDaysRange(now, 7, timeZone)), currency);
}
