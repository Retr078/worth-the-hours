import type { ReactNode } from "react";
import type { Summary } from "@/lib/analytics";
import type { Currency } from "@/lib/currency";
import { formatHours } from "@/lib/hours";
import type { Highlights } from "@/lib/insights";
import { formatMoney } from "@/lib/money";
import { cardClass } from "./ui";

export function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export function StatCard({
  name,
  swatch,
  children,
}: {
  name: string;
  swatch?: string;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={name} className={`${cardClass} space-y-1`}>
      <p className="flex items-center gap-2 text-sm font-medium text-zinc-600 dark:text-zinc-400">
        {swatch && <span aria-hidden="true" className={`size-2.5 rounded-sm ${swatch}`} />}
        {name}
      </p>
      {children}
    </div>
  );
}

/** The two totals every page agrees on: money and hours, spent and saved. */
export function SpentSavedCards({ summary, currency }: { summary: Summary; currency: Currency }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <StatCard name="Spent" swatch="bg-[#d9500f] dark:bg-[#e0601f]">
        <p className="text-2xl font-bold">{formatMoney(summary.spentMinor, currency)}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {formatHours(summary.spentHours)} of work · {plural(summary.buyCount, "purchase", "purchases")}
        </p>
      </StatCard>
      <StatCard name="Saved" swatch="bg-[#008a6a] dark:bg-[#199e85]">
        <p className="text-2xl font-bold">{formatMoney(summary.savedMinor, currency)}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {formatHours(summary.savedHours)} of work · {summary.skipCount} skipped
        </p>
      </StatCard>
    </div>
  );
}

export function TopTagCard({ tag, currency }: { tag: Highlights["topTag"]; currency: Currency }) {
  if (!tag) return null;
  return (
    <StatCard name="Top spending tag">
      <p className="break-words font-semibold">{tag.name}</p>
      <p className="text-2xl font-bold">{formatMoney(tag.spentMinor, currency)}</p>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{formatHours(tag.spentHours)} of work</p>
    </StatCard>
  );
}

export function SkipRateCard({ share }: { share: number | null }) {
  if (share === null) return null;
  return (
    <StatCard name="Skip rate">
      <p className="text-2xl font-bold">{Math.round(share * 100)}%</p>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">of the money you considered was skipped</p>
    </StatCard>
  );
}
