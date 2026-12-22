"use client";

import { useEffect } from "react";
import { applyTheme, readTheme } from "@/lib/theme";

/** Keeps the page in step when the system setting, or another tab, changes it. */
export function ThemeSync() {
  useEffect(() => {
    const update = () => applyTheme(readTheme());
    update();
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    media?.addEventListener("change", update);
    window.addEventListener("storage", update);
    return () => {
      media?.removeEventListener("change", update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return null;
}
