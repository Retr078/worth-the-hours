import { CONTEXT_OPTIONS, toggleContext, type ContextKey } from "@/lib/context";
import type { Context } from "@/lib/types";
import { chipClass, labelClass } from "./ui";

interface Props {
  value: Context | undefined;
  onChange: (next: Context | undefined) => void;
}

export function ContextPicker({ value, onChange }: Props) {
  const keys = Object.keys(CONTEXT_OPTIONS) as ContextKey[];

  return (
    <div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Optional. Helps you spot when and why you tend to spend. Stays on this device.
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
                  className={chipClass(on)}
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
    </div>
  );
}
