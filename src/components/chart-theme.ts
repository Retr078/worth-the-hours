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
 * separation and normal-vision distance against each surface. The light orange is
 * darkened to reach 3:1 on white (WCAG 1.4.11); every chart still ships a legend
 * and a data table, so colour is never the only way to read it.
 */
const LIGHT: ChartTheme = {
  saved: "#257de0",
  spent: "#d9500f",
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

const MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeMotion(onChange: () => void): () => void {
  if (!canMatch()) return () => {};
  const media = window.matchMedia(MOTION_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const prefersReducedMotion = () => canMatch() && window.matchMedia(MOTION_QUERY).matches;

/** True when the user asked the system for less motion. Animation is on by default. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false);
}
