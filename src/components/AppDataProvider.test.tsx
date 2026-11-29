import { act, render, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  createLocalStorageRepository,
  STORAGE_KEYS,
  type KeyValueStore,
} from "@/lib/repository";
import type { Settings } from "@/lib/types";
import { AppDataProvider, useAppData } from "./AppDataProvider";

function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
};

function wrapperFor(store: KeyValueStore) {
  const repository = createLocalStorageRepository(store);
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <AppDataProvider repository={repository}>{children}</AppDataProvider>;
  };
}

describe("AppDataProvider", () => {
  it("loads saved data and reports ready", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const seen: string[] = [];
    const { result } = renderHook(
      () => {
        const data = useAppData();
        seen.push(data.status);
        return data;
      },
      { wrapper: wrapperFor(store) },
    );

    expect(seen[0]).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.settings).toEqual(settings);
    expect(result.current.tags.length).toBeGreaterThan(0);
    expect(result.current.decisions).toEqual([]);
  });

  it("saves settings", async () => {
    const store = memoryStore();
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    let saved;
    act(() => {
      saved = result.current.saveSettings(settings);
    });

    expect(saved).toEqual({ ok: true, value: settings });
    expect(result.current.settings).toEqual(settings);
    expect(JSON.parse(store.getItem(STORAGE_KEYS.settings)!)).toEqual(settings);
  });

  it("records a decision using the saved hourly rate, and persists it", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const tagId = result.current.tags[0].id;

    let recorded;
    act(() => {
      recorded = result.current.recordDecision({
        title: "Shoes",
        priceMinor: 10000,
        currency: "USD",
        tagId,
        outcome: "skip",
      });
    });

    expect(recorded).toMatchObject({ ok: true, value: { hoursCost: 5, outcome: "skip" } });
    expect(result.current.decisions).toHaveLength(1);
    expect(JSON.parse(store.getItem(STORAGE_KEYS.decisions)!)).toHaveLength(1);
  });

  it("refuses to record a decision when no rate is set", async () => {
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(memoryStore()) });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    let recorded;
    act(() => {
      recorded = result.current.recordDecision({
        title: "Shoes",
        priceMinor: 10000,
        currency: "USD",
        tagId: result.current.tags[0].id,
        outcome: "buy",
      });
    });

    expect(recorded).toMatchObject({ ok: false });
    expect(result.current.decisions).toEqual([]);
  });

  it("adds tags and deletes decisions", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    act(() => {
      result.current.addTag("Travel");
    });
    expect(result.current.tags.map((t) => t.name)).toContain("Travel");

    act(() => {
      result.current.recordDecision({
        title: "Shoes",
        priceMinor: 10000,
        currency: "USD",
        tagId: result.current.tags[0].id,
        outcome: "buy",
      });
    });
    const id = result.current.decisions[0].id;

    act(() => {
      result.current.deleteDecision(id);
    });
    expect(result.current.decisions).toEqual([]);
  });

  it("remembers the chosen currency across reloads and keeps saved rates", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const first = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(first.result.current.status).toBe("ready"));

    let changed;
    act(() => {
      changed = first.result.current.setActiveCurrency("EUR");
    });
    expect(changed).toMatchObject({ ok: true });
    expect(first.result.current.settings?.activeCurrency).toBe("EUR");
    first.unmount();

    const second = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(second.result.current.status).toBe("ready"));
    expect(second.result.current.settings?.activeCurrency).toBe("EUR");
    expect(second.result.current.settings?.rates.USD).toEqual(settings.rates.USD);
  });

  it("can remember a currency before any rate has been set", async () => {
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(memoryStore()) });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    act(() => {
      result.current.setActiveCurrency("BRL");
    });

    expect(result.current.settings).toEqual({ activeCurrency: "BRL", rates: {} });
  });

  it("exposes a load error instead of silently showing empty data", async () => {
    const store = memoryStore({ [STORAGE_KEYS.decisions]: "{broken" });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.loadError).toMatch(/corrupt|invalid|could not/i);
  });

  it("throws a clear error when used outside the provider", () => {
    function Probe() {
      useAppData();
      return null;
    }
    const spy = console.error;
    console.error = () => {};
    try {
      expect(() => render(<Probe />)).toThrow(/AppDataProvider/);
    } finally {
      console.error = spy;
    }
  });

  it("keeps the same action functions across data changes", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const before = result.current;

    act(() => {
      expect(result.current.addTag("Travel").ok).toBe(true);
    });

    expect(result.current.tags).not.toBe(before.tags);
    expect(result.current.addTag).toBe(before.addTag);
    expect(result.current.recordDecision).toBe(before.recordDecision);
    expect(result.current.deleteDecision).toBe(before.deleteDecision);
    expect(result.current.setActiveCurrency).toBe(before.setActiveCurrency);
    expect(result.current.saveSettings).toBe(before.saveSettings);
  });

  it("uses the latest saved rate even from an action captured earlier", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const record = result.current.recordDecision;
    const tagId = result.current.tags[0].id;

    act(() => {
      result.current.saveSettings({
        ...settings,
        rates: { USD: { hourlyRateMinor: 4000, source: { mode: "hourly" } } },
      });
    });

    let decision;
    act(() => {
      decision = record({
        title: "Lunch",
        priceMinor: 2000,
        currency: "USD",
        tagId,
        outcome: "buy",
      });
    });

    expect(decision).toMatchObject({ ok: true, value: { hoursCost: 0.5 } });
  });
});
