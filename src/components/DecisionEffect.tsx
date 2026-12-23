"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { formatHours } from "@/lib/hours";

export const EFFECT_MS = 2600;
const MAX_BLOCKS = 10;

export interface Effect {
  kind: "skip" | "buy" | "wait";
  hours: number;
  /** How full the goal was before and after a skip, from 0 to 1. */
  goal?: { name: string; from: number; to: number };
  waitHours?: number;
}

const TITLE = { skip: "Banked", buy: "Punched", wait: "On hold" } as const;

const clock = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");

function Countdown({ hours }: { hours: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <span className="font-clock text-4xl font-bold tabular-nums text-punch">{clock(hours * 3600 - elapsed)}</span>;
}

/**
 * Plays what just happened to the hours, on a ticket mid-screen over the blurred page. Purely
 * decorative: the form's status message says the same in words, and nothing
 * here can be tapped, so the next entry is never held up.
 */
export function DecisionEffect({ effect, onDone }: { effect: Effect; onDone: () => void }) {
  const { kind, hours, goal, waitHours = 24 } = effect;
  useEffect(() => {
    const id = window.setTimeout(onDone, EFFECT_MS);
    return () => window.clearTimeout(id);
  }, [onDone]);

  const count = Math.min(Math.ceil(hours), MAX_BLOCKS);
  const extra = Math.ceil(hours) - count;

  return (
    <div
      aria-hidden="true"
      className="effect-veil pointer-events-none fixed inset-0 z-50 grid place-items-center p-4"
      style={{ "--effect-ms": `${EFFECT_MS}ms` } as CSSProperties}
    >
      <div
        data-effect={kind}
        className="w-full max-w-sm overflow-hidden rounded-2xl bg-ticket p-4 text-white shadow-xl"
      >
        <p className="font-clock text-2xl font-bold uppercase">
          {TITLE[kind]} {formatHours(hours)}
        </p>
        {kind === "wait" && <Countdown hours={waitHours} />}
        <div className="mt-2 flex min-h-8 items-center justify-center gap-1.5">
          {Array.from({ length: count }, (_, i) => (
            <span
              key={i}
              data-block
              className={`relative size-6 rounded ${kind === "wait" ? "fx-stripes" : "bg-punch"} fx-${kind}`}
              // Each block starts a beat after the last; skips fly toward the middle of the bar.
              style={{ "--delay": `${i * 90}ms`, "--dx": `${((count - 1) / 2 - i) * 30}px` } as CSSProperties}
            >
              {kind === "buy" && (
                <>
                  <span data-hole className="fx-hole absolute inset-1.5 rounded-full bg-ticket" />
                  <span className="fx-chad absolute inset-2 rounded-full bg-punch" />
                </>
              )}
            </span>
          ))}
          {extra > 0 && <span className="text-sm">+{extra}</span>}
        </div>
        {kind === "skip" && (
          <div className="mt-6 text-sm">
            {goal ? `Goal: ${goal.name}` : "Time banked"}
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-white/20">
              <div
                className="fx-fill h-full origin-left bg-emerald-400"
                style={{ "--from": goal?.from ?? 0, "--to": goal?.to ?? 1 } as CSSProperties}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
