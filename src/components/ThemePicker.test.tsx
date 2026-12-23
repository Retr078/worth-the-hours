import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { THEME_KEY } from "@/lib/theme";
import { ThemePicker } from "./ThemePicker";

describe("ThemePicker", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("starts on System and switches the app to dark", async () => {
    const user = userEvent.setup();
    render(<ThemePicker />);
    expect(screen.getByRole("radio", { name: "System" })).toBeChecked();

    await user.click(screen.getByRole("radio", { name: "Dark" }));

    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
  });

  it("shows the saved choice", () => {
    localStorage.setItem(THEME_KEY, "light");
    render(<ThemePicker />);
    expect(screen.getByRole("radio", { name: "Light" })).toBeChecked();
  });

  it("follows a choice made in another tab", () => {
    render(<ThemePicker />);
    act(() => {
      localStorage.setItem(THEME_KEY, "dark");
      window.dispatchEvent(new StorageEvent("storage", { key: THEME_KEY }));
    });
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
  });
});
