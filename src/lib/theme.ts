import { fail, ok, type Result } from "./result";

/** A per-device preference, so it is kept apart from the saved data and save files. */
export const THEME_KEY = "timecost.theme";
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const DARK_QUERY = "(prefers-color-scheme: dark)";

export const systemPrefersDark = (): boolean =>
  typeof window.matchMedia === "function" && window.matchMedia(DARK_QUERY).matches;

/** A choice that could not be stored still holds until the page is closed. */
let unsaved: Theme | null = null;
const listeners = new Set<() => void>();

/** Tells `onChange` about a choice made here or in another tab. */
export function subscribeTheme(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function readTheme(): Theme {
  if (unsaved) return unsaved;
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return THEMES.find((theme) => theme === stored) ?? "system";
  } catch {
    return "system";
  }
}

export function applyTheme(theme: Theme, prefersDark: boolean = systemPrefersDark()): void {
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", dark);
}

export function saveTheme(theme: Theme): Result<Theme> {
  applyTheme(theme);
  let result: Result<Theme>;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
    unsaved = null;
    result = ok(theme);
  } catch {
    unsaved = theme;
    result = fail("Could not remember that choice. Browser storage may be full or blocked.");
  }
  listeners.forEach((listener) => listener());
  return result;
}

/**
 * Runs in <head> before anything is painted, so a dark page never flashes light.
 * Only the read is guarded: with storage blocked it still follows the system.
 */
export const THEME_SCRIPT = `var t=null;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}document.documentElement.classList.toggle("dark",t==="dark"||(t!=="light"&&!!window.matchMedia&&matchMedia("${DARK_QUERY}").matches))`;
