"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatHours } from "@/lib/hours";
import { formatMoney } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { Decision, Tag } from "@/lib/types";
import { cardClass, primaryButton, secondaryButton } from "./ui";

interface Props {
  decisions: Decision[];
  tags: Tag[];
  /** Returns the outcome so the list only announces deletions that worked. */
  onDelete: (id: string) => Result<void>;
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function HistoryList({ decisions, tags, onDelete }: Props) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const regionRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const deleteButtons = useRef(new Map<string, HTMLButtonElement>());

  // Moving focus onto the safe choice means a stray Enter never deletes.
  useEffect(() => {
    if (pendingId) cancelRef.current?.focus();
  }, [pendingId]);

  const newestFirst = useMemo(
    () =>
      [...decisions].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [decisions],
  );
  const tagNames = useMemo(() => new Map(tags.map((tag) => [tag.id, tag.name])), [tags]);

  const cancel = (id: string) => {
    setPendingId(null);
    deleteButtons.current.get(id)?.focus();
  };

  const confirm = (decision: Decision) => {
    const result = onDelete(decision.id);
    setPendingId(null);
    if (result.ok) {
      setAnnouncement(`Deleted “${decision.title}”.`);
      // The deleted row is about to disappear, so focus has to land somewhere stable.
      regionRef.current?.focus();
    } else {
      deleteButtons.current.get(decision.id)?.focus();
    }
  };

  return (
    <div
      ref={regionRef}
      tabIndex={-1}
      role="group"
      aria-label="Decision history"
      className="space-y-3 outline-none"
    >
      <div role="status" className="sr-only">
        {announcement}
      </div>

      {decisions.length === 0 ? (
        <p className={cardClass}>
          No decisions yet. Record one on the Decide page and it will show up here.
        </p>
      ) : (
        <ul className="space-y-3">
          {newestFirst.map((decision) => {
            const bought = decision.outcome === "buy";
            const confirming = pendingId === decision.id;
            return (
              <li key={decision.id} className={cardClass}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <p className="break-words font-semibold">{decision.title}</p>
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
                      aria-expanded={confirming}
                      ref={(node) => {
                        if (node) deleteButtons.current.set(decision.id, node);
                        else deleteButtons.current.delete(decision.id);
                      }}
                      onClick={() => setPendingId(decision.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {confirming && (
                  <div
                    role="group"
                    aria-label={`Confirm deleting ${decision.title}`}
                    className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
                    onKeyDown={(event) => {
                      if (event.key === "Escape") cancel(decision.id);
                    }}
                  >
                    <p className="mr-auto text-sm">Delete this decision for good?</p>
                    <button
                      type="button"
                      ref={cancelRef}
                      className={secondaryButton}
                      onClick={() => cancel(decision.id)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className={primaryButton}
                      onClick={() => confirm(decision)}
                    >
                      Yes, delete
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
