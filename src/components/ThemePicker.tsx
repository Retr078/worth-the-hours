"use client";

import { useState, useSyncExternalStore } from "react";
import { readTheme, saveTheme, subscribeTheme, THEMES, type Theme } from "@/lib/theme";
import { LiveMessage } from "./LiveMessage";
import { cardClass } from "./ui";

const LABELS: Record<Theme, string> = { system: "System", light: "Light", dark: "Dark" };

export function ThemePicker() {
  const theme = useSyncExternalStore<Theme>(subscribeTheme, readTheme, () => "system");
  const [error, setError] = useState<string | null>(null);

  const choose = (next: Theme) => {
    const saved = saveTheme(next);
    setError(saved.ok ? null : saved.error);
  };

  return (
    <fieldset className={`${cardClass} space-y-2`}>
      <legend className="sr-only">Appearance</legend>
      <p aria-hidden="true" className="text-lg font-semibold">
        Appearance
      </p>
      <div className="flex flex-wrap gap-x-6">
        {THEMES.map((option) => (
          <label key={option} className="flex min-h-11 items-center gap-2">
            <input
              type="radio"
              name="theme"
              className="accent-cobalt-600 dark:accent-cobalt-300"
              checked={theme === option}
              onChange={() => choose(option)}
            />
            {LABELS[option]}
          </label>
        ))}
      </div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        System follows your device. This choice stays on this device.
      </p>
      <LiveMessage kind="error">{error}</LiveMessage>
    </fieldset>
  );
}
