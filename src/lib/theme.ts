import { fail, ok, type Result } from "./result";

/** A per-device preference, so it is kept apart from the saved data and save files. */
export const THEME_KEY = "timecost.theme";
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const DARK_QUERY = "(prefers-color-scheme: dark)";

export const systemPrefersDark = (): boolean =>
  typeof window.matchMedia === "function" && window.matchMedia(DARK_QUERY).matches;

export function readTheme(): Theme {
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
  try {
    window.localStorage.setItem(THEME_KEY, theme);
    return ok(theme);
  } catch {
    return fail("Could not remember that choice. Browser storage may be full or blocked.");
  }
}

/** Runs in <head> before anything is painted, so a dark page never flashes light. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");document.documentElement.classList.toggle("dark",t==="dark"||(t!=="light"&&!!window.matchMedia&&matchMedia("${DARK_QUERY}").matches))}catch(e){}`;
