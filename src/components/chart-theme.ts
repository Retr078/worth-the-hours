import { useSyncExternalStore } from "react";

export interface ChartTheme {
  /** Series 1 (blue): money and time saved by skipping. */
  saved: string;
  /** Series 2 (orange): money and time spent. */
  spent: string;
  grid: string;
  text: string;
  surface: string;
}

/**
 * Categorical slots 1 and 2 of the reference palette, validated for colour-blind
 * separation and normal-vision distance against each surface. Light orange is
 * 2.88:1 on white, so every chart also ships a legend and a data table.
 */
const LIGHT: ChartTheme = {
  saved: "#257de0",
  spent: "#f47230",
  grid: "#e4e4e7",
  text: "#52525b",
  surface: "#ffffff",
};

const DARK: ChartTheme = {
  saved: "#338ced",
  spent: "#e76624",
  grid: "#3f3f46",
  text: "#a1a1aa",
  surface: "#18181b",
};

const QUERY = "(prefers-color-scheme: dark)";
const canMatch = () => typeof window !== "undefined" && typeof window.matchMedia === "function";

function subscribe(onChange: () => void): () => void {
  if (!canMatch()) return () => {};
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const isDark = () => canMatch() && window.matchMedia(QUERY).matches;

/** Chart colours for the current light or dark mode. Light on the server. */
export function useChartTheme(): ChartTheme {
  return useSyncExternalStore(subscribe, isDark, () => false) ? DARK : LIGHT;
}
