"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { DecisionEffect, type Effect } from "./DecisionEffect";
import { LiveMessage } from "./LiveMessage";
import { PurchaseSteps, type PurchaseProps, type Saved } from "./PurchaseSteps";

/** The card that starts a purchase, and the pop-up that asks about it. */
export function DecisionForm(props: PurchaseProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  /** How many were saved. Also numbers each message and animation. */
  const [saves, setSaves] = useState(0);
  /** Which entry the pop-up holds. It moves on when reopened, so a closed draft is kept. */
  const [entry, setEntry] = useState(0);
  const [saved, setSaved] = useState<Saved | null>(null);
  /** The animation for the choice just saved. */
  const [effect, setEffect] = useState<Effect | null>(null);
  const endEffect = useCallback(() => setEffect(null), []);

  // A hidden page keeps its state, so drop the animation rather than replay it on
  // return, and close the pop-up, which would go on blocking the page that replaced it.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      setEffect(null);
      if (dialog?.open) dialog.close();
    };
  }, []);

  const open = () => {
    setEntry(saves);
    setSaved(null);
    dialogRef.current?.showModal();
    // A resumed draft does not remount, so put focus back on its question here.
    dialogRef.current?.querySelector<HTMLElement>("[data-focus]")?.focus();
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={open}
        className="group flex w-full items-center gap-4 rounded-2xl bg-ticket p-5 text-left text-white shadow-sm transition-[scale] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt-600 active:scale-[0.98] motion-reduce:active:scale-100 dark:bg-zinc-800 dark:focus-visible:outline-cobalt-300"
      >
        <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-punch text-ticket">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-7 transition-transform duration-300 ease-out group-hover:rotate-90 motion-reduce:transition-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
        <span>
          <span className="block text-xl font-bold">Add a new purchase</span>
          <span className="block text-sm text-zinc-300">See what it costs in hours, then decide.</span>
        </span>
      </button>

      <LiveMessage kind="status" nonce={saves} tone={saved?.tone}>
        {saved?.text}
      </LiveMessage>

      <dialog
        ref={dialogRef}
        aria-label="Add a new purchase"
        className="purchase-card m-auto max-h-[88dvh] w-[min(28rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl bg-white p-0 text-foreground shadow-2xl open:flex max-sm:mt-[6dvh] dark:border dark:border-zinc-700 dark:bg-zinc-900"
      >
        <PurchaseSteps
          key={entry}
          {...props}
          onClose={() => dialogRef.current?.close()}
          onSaved={(next) => {
            dialogRef.current?.close();
            setSaves((n) => n + 1);
            setSaved(next);
            setEffect(next.effect);
          }}
        />
      </dialog>

      {effect && <DecisionEffect key={saves} effect={effect} onDone={endEffect} />}
    </div>
  );
}
