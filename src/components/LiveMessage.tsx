import type { ReactNode } from "react";
import { errorClass, spentClass, successClass, waitClass } from "./ui";

interface Props {
  kind: "error" | "status";
  /** Lets form fields point at the message with aria-describedby. */
  id?: string;
  /** Extra classes for the always-present wrapper (for example grid spans). */
  className?: string;
  /**
   * Changes whenever a new message is shown. The text is re-created, so a
   * message identical to the last one is announced again.
   */
  nonce?: number | string;
  /** Colours a status after the choice it reports. Defaults to the success colour. */
  tone?: "skip" | "buy" | "wait";
  /** The message text. Leave empty to show nothing. */
  children?: ReactNode;
}

const TONES = { skip: successClass, buy: spentClass, wait: waitClass };

/**
 * A message box whose live region is always in the page. Screen readers only
 * announce changes inside a region that already exists, so the wrapper stays
 * mounted and only its text comes and goes.
 */
export function LiveMessage({ kind, id, className = "", nonce, tone = "skip", children }: Props) {
  const isError = kind === "error";
  return (
    <div
      id={id}
      role={isError ? "alert" : "status"}
      className={`empty:m-0 ${className}`.trim()}
    >
      {children ? (
        <p key={nonce} className={isError ? errorClass : TONES[tone]}>
          {children}
        </p>
      ) : null}
    </div>
  );
}
