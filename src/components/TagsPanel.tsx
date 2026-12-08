"use client";

import { useEffect, useRef, useState } from "react";
import type { Result } from "@/lib/result";
import type { Tag } from "@/lib/types";
import { LiveMessage } from "./LiveMessage";
import { cardClass, fieldClass, labelClass, primaryButton, secondaryButton } from "./ui";

interface Props {
  tags: Tag[];
  /** How many decisions use each tag id. */
  uses: ReadonlyMap<string, number>;
  /** Tags used by parked items, which are not decisions yet. */
  parked?: ReadonlySet<string>;
  onRename: (id: string, name: string) => Result<Tag>;
  /** `moveTo` takes over the decisions of a tag that is in use. */
  onDelete: (id: string, moveTo?: string) => Result<void>;
}

type Open = { id: string; action: "rename" | "delete" } | null;
type Message = { id: number; kind: "error" | "status"; text: string };

/** Rename or delete tags. New ones are added on the Decide page. */
export function TagsPanel({ tags, uses, parked, onRename, onDelete }: Props) {
  const [open, setOpen] = useState<Open>(null);
  const [name, setName] = useState("");
  const [moveTo, setMoveTo] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  const messageCount = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const fieldRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) fieldRef.current?.focus();
  }, [open]);

  const show = (kind: Message["kind"], text: string) => {
    messageCount.current += 1;
    setMessage({ id: messageCount.current, kind, text });
  };

  const start = (tag: Tag, action: "rename" | "delete") => {
    setOpen({ id: tag.id, action });
    setName(tag.name);
    setMoveTo("");
    setMessage(null);
  };

  /** The button that opened the control, so focus can go back to it. */
  const openerRef = useRef<HTMLButtonElement | null>(null);

  const close = () => {
    setOpen(null);
    openerRef.current?.focus();
  };

  const rename = (tag: Tag) => {
    const result = onRename(tag.id, name);
    if (!result.ok) return show("error", result.error);
    close();
    show("status", `Renamed “${tag.name}”.`);
  };

  const remove = (tag: Tag) => {
    const result = onDelete(tag.id, moveTo || undefined);
    if (!result.ok) return show("error", result.error);
    setOpen(null);
    // Its row is gone, so there is no button to go back to.
    headingRef.current?.focus();
    show("status", `Deleted “${tag.name}”.`);
  };

  return (
    <section aria-labelledby="tags-heading" className={`${cardClass} space-y-4`}>
      <h2 id="tags-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold">
        Tags
      </h2>

      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {tags.map((tag) => {
          const used = uses.get(tag.id) ?? 0;
          const action = open?.id === tag.id ? open.action : null;
          return (
            <li key={tag.id} className="space-y-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-auto break-words font-medium">{tag.name}</span>
                <button
                  type="button"
                  className={secondaryButton}
                  aria-label={`Rename ${tag.name}`}
                  onClick={(event) => {
                    openerRef.current = event.currentTarget;
                    start(tag, "rename");
                  }}
                >
                  Rename
                </button>
                <button
                  type="button"
                  className={secondaryButton}
                  aria-label={`Delete ${tag.name}`}
                  onClick={(event) => {
                    openerRef.current = event.currentTarget;
                    start(tag, "delete");
                  }}
                >
                  Delete
                </button>
              </div>

              {action === "rename" && (
                <form
                  noValidate
                  className="space-y-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    rename(tag);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") close();
                  }}
                >
                  <label htmlFor="tag-name" className={labelClass}>
                    New name for {tag.name}
                  </label>
                  <input
                    id="tag-name"
                    ref={(node) => {
                      fieldRef.current = node;
                    }}
                    type="text"
                    autoComplete="off"
                    maxLength={40}
                    className={fieldClass}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <button type="submit" className={primaryButton}>
                      Save name
                    </button>
                    <button type="button" className={secondaryButton} onClick={close}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {action === "delete" && (
                <div
                  role="group"
                  aria-label={`Confirm deleting ${tag.name}`}
                  className="space-y-2"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") close();
                  }}
                >
                  {used > 0 && (
                    <div>
                      <label htmlFor="move-to" className={labelClass}>
                        Move {used} {parked?.has(tag.id) ? "item" : "decision"}
                        {used === 1 ? "" : "s"} to
                      </label>
                      <select
                        id="move-to"
                        ref={(node) => {
                          fieldRef.current = node;
                        }}
                        className={fieldClass}
                        value={moveTo}
                        onChange={(e) => setMoveTo(e.target.value)}
                      >
                        <option value="">Choose a tag</option>
                        {tags
                          .filter((other) => other.id !== tag.id)
                          .map((other) => (
                            <option key={other.id} value={other.id}>
                              {other.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button type="button" className={primaryButton} onClick={() => remove(tag)}>
                      Delete tag
                    </button>
                    <button
                      type="button"
                      ref={(node) => {
                        // Without a list to choose from, focus the safe button.
                        if (used === 0) fieldRef.current = node;
                      }}
                      className={secondaryButton}
                      onClick={close}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <LiveMessage kind="error" nonce={message?.id}>
        {message?.kind === "error" ? message.text : null}
      </LiveMessage>
      <LiveMessage kind="status" nonce={message?.id}>
        {message?.kind === "status" ? message.text : null}
      </LiveMessage>
    </section>
  );
}
