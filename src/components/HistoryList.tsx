"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { browserTimeZone } from "@/lib/calendar";
import { filterHistory, NO_FILTERS, UNTAGGED } from "@/lib/history-filter";
import { followUpLabel } from "@/lib/followup";
import { formatHours } from "@/lib/hours";
import { formatMoney } from "@/lib/money";
import type { DecisionInput } from "@/lib/decision";
import type { Result } from "@/lib/result";
import type { Decision, Tag } from "@/lib/types";
import { DecisionEditForm } from "./DecisionEditForm";
import { HistoryFilterBar } from "./HistoryFilterBar";
import { cardClass, primaryButton, secondaryButton } from "./ui";

interface Props {
  decisions: Decision[];
  tags: Tag[];
  /** Returns the outcome so the list only announces deletions that worked. */
  onDelete: (id: string) => Result<void>;
  /** When given, each row gets an Edit button. */
  onUpdate?: (id: string, input: DecisionInput) => Result<Decision>;
  /** The zone dates are shown in. Defaults to this browser's. */
  timeZone?: string;
  /** What this price means for the savings goal, if that can be said. */
  delayNote?: (decision: Decision) => string | null;
}

export function HistoryList({ decisions, tags, onDelete, onUpdate, timeZone, delayNote }: Props) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  /** The row whose Edit button should take focus once its form has closed. */
  const [refocusEditId, setRefocusEditId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });
  const [filters, setFilters] = useState(NO_FILTERS);
  const regionRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  /** Where focus goes once the deleted row is gone: a row id, or the list itself. */
  const focusAfterDelete = useRef<string | "region" | null>(null);

  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone,
      }),
    [timeZone],
  );

  const deleteButtonFor = useCallback(
    (id: string): HTMLButtonElement | undefined =>
      Array.from(
        regionRef.current?.querySelectorAll<HTMLButtonElement>("[data-delete-id]") ?? [],
      ).find((button) => button.dataset.deleteId === id),
    [],
  );

  // Runs once the list has re-rendered without the deleted row and the
  // confirm question is closed.
  useEffect(() => {
    const target = focusAfterDelete.current;
    if (target === null) return;
    focusAfterDelete.current = null;
    if (target === "region") regionRef.current?.focus();
    else (deleteButtonFor(target) ?? regionRef.current)?.focus();
  }, [decisions, pendingId, deleteButtonFor]);

  // Runs after the edit form has unmounted, so the Edit button exists to focus.
  useEffect(() => {
    if (refocusEditId === null || editingId !== null) return;
    const button = regionRef.current?.querySelector<HTMLButtonElement>(
      `[data-edit-id="${CSS.escape(refocusEditId)}"]`,
    );
    // The saved changes can filter the row out, so fall back to the list.
    (button ?? regionRef.current)?.focus();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot focus request
    setRefocusEditId(null);
  }, [refocusEditId, editingId]);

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

  const currencies = useMemo(
    () => [...new Set(decisions.map((d) => d.currency))].sort(),
    [decisions],
  );
  const hasUntagged = decisions.some((d) => !tagNames.has(d.tagId));

  // A filter can outlive its option, for example a tag deleted in another tab.
  const applied = {
    ...filters,
    tagId: (filters.tagId === UNTAGGED ? hasUntagged : tagNames.has(filters.tagId))
      ? filters.tagId
      : "",
    currency: currencies.length > 1 && currencies.some((c) => c === filters.currency)
      ? filters.currency
      : ("" as const),
  };
  // Forget it for good, so it cannot reapply itself if the option comes back.
  if (applied.tagId !== filters.tagId || applied.currency !== filters.currency) {
    setFilters(applied);
  }
  const { matches, dateError } = filterHistory(
    newestFirst,
    applied,
    new Set(tagNames.keys()),
    timeZone ?? browserTimeZone(),
  );
  // A row with an open form or question stays, so typing a search cannot discard it.
  const matched = new Set(matches.map((d) => d.id));
  const visible = newestFirst.filter(
    (d) => matched.has(d.id) || d.id === editingId || d.id === pendingId,
  );

  const closeEditor = (id: string) => {
    setEditingId(null);
    setRefocusEditId(id);
  };

  const save = (decision: Decision, input: DecisionInput): Result<Decision> => {
    // Without a handler there is nothing to save; the Edit button is not shown either.
    if (!onUpdate) return { ok: false, error: "Editing is not available." };
    const result = onUpdate(decision.id, input);
    if (result.ok) {
      setAnnouncement((previous) => ({
        id: previous.id + 1,
        text: `Saved changes to “${result.value.title}”.`,
      }));
      closeEditor(decision.id);
    }
    return result;
  };

  const cancel = (id: string) => {
    // Focus after the render: closing the question can filter the row out.
    focusAfterDelete.current = id;
    setPendingId(null);
  };

  const confirm = (decision: Decision) => {
    // Keep the user's place: focus the next row, or the one before it, or the list.
    const index = visible.findIndex((d) => d.id === decision.id);
    const neighbour = visible[index + 1] ?? visible[index - 1];

    focusAfterDelete.current = neighbour?.id ?? "region";
    const result = onDelete(decision.id);
    setPendingId(null);
    if (result.ok) {
      setAnnouncement((previous) => ({ id: previous.id + 1, text: `Deleted “${decision.title}”.` }));
    } else {
      focusAfterDelete.current = decision.id;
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
        {announcement.text ? <span key={announcement.id}>{announcement.text}</span> : null}
      </div>

      {decisions.length > 0 && (
        <HistoryFilterBar
          filters={applied}
          onChange={setFilters}
          tags={tags}
          hasUntagged={hasUntagged}
          currencies={currencies}
          dateError={dateError}
          shown={visible.length}
          total={decisions.length}
        />
      )}

      {decisions.length === 0 ? (
        <p className={cardClass}>
          No decisions yet. Record one on the Decide page and it will show up here.
        </p>
      ) : visible.length === 0 ? (
        <p className={cardClass}>No decisions match these filters.</p>
      ) : (
        <ul className="space-y-3">
          {visible.map((decision) => {
            const bought = decision.outcome === "buy";
            const confirming = pendingId === decision.id;
            const editing = editingId === decision.id;
            const note = delayNote?.(decision);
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
                      {followUpLabel(decision) && (
                        <span className="text-zinc-600 dark:text-zinc-400">
                          {" · "}
                          <span>{followUpLabel(decision)}</span>
                        </span>
                      )}
                    </p>
                    {note && (
                      <p className="break-words text-sm text-zinc-600 dark:text-zinc-400">{note}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className="font-semibold">
                      {formatMoney(decision.priceMinor, decision.currency)}
                    </span>
                    <span className="text-sm text-zinc-600 dark:text-zinc-400">
                      {formatHours(decision.hoursCost)}
                    </span>
                    {onUpdate && (
                      <button
                        type="button"
                        className={secondaryButton}
                        aria-label={`Edit ${decision.title}`}
                        aria-expanded={editing}
                        data-edit-id={decision.id}
                        onClick={() => {
                          setPendingId(null);
                          setEditingId(decision.id);
                        }}
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      className={secondaryButton}
                      aria-label={`Delete ${decision.title}`}
                      aria-expanded={confirming}
                      data-delete-id={decision.id}
                      onClick={() => setPendingId(decision.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {editing && (
                  <DecisionEditForm
                    timeZone={timeZone}
                    decision={decision}
                    tags={tags}
                    onSave={(input) => save(decision, input)}
                    onCancel={() => closeEditor(decision.id)}
                  />
                )}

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
