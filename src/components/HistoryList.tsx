"use client";

import { formatHours } from "@/lib/hours";
import { formatMoney } from "@/lib/money";
import type { Decision, Tag } from "@/lib/types";
import { cardClass, secondaryButton } from "./ui";

interface Props {
  decisions: Decision[];
  tags: Tag[];
  onDelete: (id: string) => void;
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function HistoryList({ decisions, tags, onDelete }: Props) {
  if (decisions.length === 0) {
    return (
      <p className={cardClass}>
        No decisions yet. Record one on the Decide page and it will show up here.
      </p>
    );
  }

  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name]));
  const newestFirst = [...decisions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <ul className="space-y-3">
      {newestFirst.map((decision) => {
        const bought = decision.outcome === "buy";
        return (
          <li
            key={decision.id}
            className={`${cardClass} flex items-start justify-between gap-4`}
          >
            <div className="min-w-0 space-y-1">
              <p className="truncate font-semibold">{decision.title}</p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                <span>{tagNames.get(decision.tagId) ?? "Untagged"}</span>
                {" · "}
                <time dateTime={decision.createdAt}>
                  {dateFormat.format(new Date(decision.createdAt))}
                </time>
              </p>
              <p className="text-sm">
                <span
                  className={`font-medium ${
                    bought
                      ? "text-zinc-900 dark:text-zinc-100"
                      : "text-emerald-700 dark:text-emerald-400"
                  }`}
                >
                  {bought ? "Bought" : "Skipped"}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              <span className="font-semibold">
                {formatMoney(decision.priceMinor, decision.currency)}
              </span>
              <span className="text-sm text-zinc-600 dark:text-zinc-400">
                {formatHours(decision.hoursCost)}
              </span>
              <button
                type="button"
                className={secondaryButton}
                aria-label={`Delete ${decision.title}`}
                onClick={() => onDelete(decision.id)}
              >
                Delete
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
