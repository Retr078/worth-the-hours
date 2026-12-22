import { useSyncExternalStore } from "react";

export interface ChartTheme {
  /** Series 1 (green): money and time saved by skipping. */
  saved: string;
  /** Series 2 (orange-red): money and time spent. */
  spent: string;
  grid: string;
  text: string;
  surface: string;
}

/**
 * Saved is teal-green and spent is orange-red, matching the buttons. Both pairs
 * pass lightness, colour-blind separation and 3:1 contrast checks on their
 * surface; every chart also ships a legend and a data table.
 */
const LIGHT: ChartTheme = {
  saved: "#008a6a",
  spent: "#d9500f",
  grid: "#d5dbec",
  text: "#4a5478",
  surface: "#ffffff",
};

const DARK: ChartTheme = {
  saved: "#199e85",
  spent: "#e0601f",
  grid: "#333d63",
  text: "#a7b0d4",
  surface: "#151b33",
};

const canMatch = () => typeof window !== "undefined" && typeof window.matchMedia === "function";

/** The theme is a class on <html>, set from the user's choice or the system. */
function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const isDark = () => document.documentElement.classList.contains("dark");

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
