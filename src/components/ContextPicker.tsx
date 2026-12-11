import { CONTEXT_OPTIONS, toggleContext, type ContextKey } from "@/lib/context";
import type { Context } from "@/lib/types";
import { labelClass } from "./ui";

const chipClass =
  "min-h-11 rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";
const chipOff = "border-zinc-400 text-zinc-800 dark:border-zinc-600 dark:text-zinc-200";
const chipOn = "border-emerald-700 bg-emerald-700 text-white";

interface Props {
  value: Context | undefined;
  onChange: (next: Context | undefined) => void;
}

/** Collapsed by default, so logging stays quick for anyone who skips it. */
export function ContextPicker({ value, onChange }: Props) {
  const keys = Object.keys(CONTEXT_OPTIONS) as ContextKey[];

  return (
    <details>
      <summary className="cursor-pointer py-2 text-sm font-semibold">
        Add context (optional)
      </summary>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Helps you spot when and why you tend to spend. Stays on this device.
      </p>
      {keys.map((key) => (
        <fieldset key={key} className="mt-3">
          <legend className={labelClass}>{CONTEXT_OPTIONS[key].label}</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {Object.entries(CONTEXT_OPTIONS[key].options).map(([option, text]) => {
              const on = value?.[key] === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={on}
                  className={`${chipClass} ${on ? chipOn : chipOff}`}
                  onClick={() =>
                    onChange(toggleContext(value, key, option as NonNullable<Context[typeof key]>))
                  }
                >
                  {on && (
                    <span aria-hidden="true" className="mr-1">
                      ✓
                    </span>
                  )}
                  {text}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </details>
  );
}
