import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useChartTheme, usePrefersReducedMotion } from "./chart-theme";

type Listener = () => void;

/** A controllable stand-in for window.matchMedia. */
function mockMedia(initial: Record<string, boolean>) {
  const state = { ...initial };
  const listeners = new Map<string, Set<Listener>>();

  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return state[query] ?? false;
    },
    media: query,
    addEventListener: (_: string, fn: Listener) => {
      listeners.set(query, (listeners.get(query) ?? new Set()).add(fn));
    },
    removeEventListener: (_: string, fn: Listener) => {
      listeners.get(query)?.delete(fn);
    },
  }));

  return {
    set(query: string, value: boolean) {
      state[query] = value;
      listeners.get(query)?.forEach((fn) => fn());
    },
    listenerCount: (query: string) => listeners.get(query)?.size ?? 0,
  };
}

const DARK = "(prefers-color-scheme: dark)";
const REDUCED = "(prefers-reduced-motion: reduce)";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useChartTheme", () => {
  it("uses the light colours by default, with an orange that reaches 3:1 on white", () => {
    mockMedia({ [DARK]: false });
    const { result } = renderHook(() => useChartTheme());
    expect(result.current.surface).toBe("#ffffff");
    expect(result.current.spent).toBe("#d9500f");
    expect(result.current.saved).toBe("#257de0");
  });

  it("uses the dark colours in dark mode", () => {
    mockMedia({ [DARK]: true });
    const { result } = renderHook(() => useChartTheme());
    expect(result.current.surface).toBe("#18181b");
  });

  it("follows the system when the mode changes", () => {
    const media = mockMedia({ [DARK]: false });
    const { result } = renderHook(() => useChartTheme());

    act(() => media.set(DARK, true));

    expect(result.current.surface).toBe("#18181b");
  });

  it("stops listening when unmounted", () => {
    const media = mockMedia({ [DARK]: false });
    const { unmount } = renderHook(() => useChartTheme());
    expect(media.listenerCount(DARK)).toBe(1);
    unmount();
    expect(media.listenerCount(DARK)).toBe(0);
  });
});

describe("usePrefersReducedMotion", () => {
  it("is false when the user has not asked for less motion", () => {
    mockMedia({ [REDUCED]: false });
    expect(renderHook(() => usePrefersReducedMotion()).result.current).toBe(false);
  });

  it("is true when the user has asked for less motion", () => {
    mockMedia({ [REDUCED]: true });
    expect(renderHook(() => usePrefersReducedMotion()).result.current).toBe(true);
  });

  it("follows the system setting while the page is open", () => {
    const media = mockMedia({ [REDUCED]: false });
    const { result } = renderHook(() => usePrefersReducedMotion());

    act(() => media.set(REDUCED, true));

    expect(result.current).toBe(true);
  });

  it("stops listening when unmounted", () => {
    const media = mockMedia({ [REDUCED]: false });
    const { unmount } = renderHook(() => usePrefersReducedMotion());
    unmount();
    expect(media.listenerCount(REDUCED)).toBe(0);
  });
});
