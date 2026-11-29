import type { ReactNode } from "react";
import { errorClass, successClass } from "./ui";

interface Props {
  kind: "error" | "status";
  /** Lets form fields point at the message with aria-describedby. */
  id?: string;
  /** Extra classes for the always-present wrapper (for example grid spans). */
  className?: string;
  /** The message text. Leave empty to show nothing. */
  children?: ReactNode;
}

/**
 * A message box whose live region is always in the page. Screen readers only
 * announce changes inside a region that already exists, so the wrapper stays
 * mounted and only its text comes and goes.
 */
export function LiveMessage({ kind, id, className = "", children }: Props) {
  const isError = kind === "error";
  return (
    <div
      id={id}
      role={isError ? "alert" : "status"}
      className={`empty:m-0 ${className}`.trim()}
    >
      {children ? <p className={isError ? errorClass : successClass}>{children}</p> : null}
    </div>
  );
}
