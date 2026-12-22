import { beforeEach, describe, expect, it } from "vitest";
import { applyTheme, readTheme, saveTheme, THEME_KEY, THEME_SCRIPT } from "./theme";

const root = document.documentElement;

describe("theme", () => {
  beforeEach(() => {
    localStorage.clear();
    root.className = "";
  });

  it("follows the system until the user chooses", () => {
    expect(readTheme()).toBe("system");
    localStorage.setItem(THEME_KEY, "purple");
    expect(readTheme()).toBe("system");
  });

  it("remembers a choice and applies it", () => {
    expect(saveTheme("dark").ok).toBe(true);
    expect(readTheme()).toBe("dark");
    expect(root.classList.contains("dark")).toBe(true);
    saveTheme("light");
    expect(root.classList.contains("dark")).toBe(false);
  });

  it("uses the system setting for System", () => {
    applyTheme("system", true);
    expect(root.classList.contains("dark")).toBe(true);
    applyTheme("system", false);
    expect(root.classList.contains("dark")).toBe(false);
    applyTheme("light", true);
    expect(root.classList.contains("dark")).toBe(false);
  });

  it("applies a saved choice from the script that runs before first paint", () => {
    localStorage.setItem(THEME_KEY, "dark");
    new Function(THEME_SCRIPT)();
    expect(root.classList.contains("dark")).toBe(true);
  });
});
