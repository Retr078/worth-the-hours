import type { Context } from "./types";

/** The optional details a user can tap when logging an item. */
export const CONTEXT_OPTIONS = {
  device: { label: "Device", options: { phone: "Phone", computer: "Computer", tablet: "Tablet" } },
  place: {
    label: "Where are you?",
    options: { home: "Home", commute: "Commute", store: "Store", work: "Work" },
  },
  mood: {
    label: "Mood",
    options: { happy: "Happy", bored: "Bored", stressed: "Stressed", tired: "Tired", sad: "Sad" },
  },
  source: {
    label: "What prompted it?",
    options: { ad: "Ad", social: "Social media", browsing: "Browsing" },
  },
} as const;

export type ContextKey = keyof typeof CONTEXT_OPTIONS;

/**
 * Picks `value` for `key`, or clears it when it was already picked. Returns
 * undefined once nothing is picked. Does not change the input.
 */
export function toggleContext<K extends ContextKey>(
  context: Context | undefined,
  key: K,
  value: NonNullable<Context[K]>,
): Context | undefined {
  const { [key]: current, ...rest } = context ?? {};
  const next: Context = current === value ? rest : { ...rest, [key]: value };
  return Object.keys(next).length ? next : undefined;
}
