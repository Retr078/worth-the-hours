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

  it("edits a decision, keeping its rate snapshot even after the rate changes", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const tagId = result.current.tags[0].id;

    act(() => {
      result.current.recordDecision({
        title: "Shoes",
        priceMinor: 10000,
        currency: "USD",
        tagId,
        outcome: "skip",
      });
    });
    const original = result.current.decisions[0];
    expect(original.hoursCost).toBe(5);

    act(() => {
      result.current.saveSettings({
        ...settings,
        rates: { USD: { hourlyRateMinor: 4000, source: { mode: "hourly" } } },
      });
    });

    let edited;
    act(() => {
      edited = result.current.updateDecision(original.id, {
        title: "Boots",
        priceMinor: 20000,
        currency: "USD",
        tagId,
        outcome: "buy",
      });
    });

    expect(edited).toMatchObject({ ok: true });
    const saved = result.current.decisions[0];
    expect(saved).toMatchObject({
      id: original.id,
      title: "Boots",
      outcome: "buy",
      hourlyRateAtDecisionMinor: 2000,
      hoursCost: 10,
      createdAt: original.createdAt,
    });
  });

  it("records a follow-up answer, and 'bought anyway' turns a skip into a buy", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    act(() => {
      result.current.recordDecision({
        title: "Shoes",
        priceMinor: 10000,
        currency: "USD",
        tagId: result.current.tags[0].id,
        outcome: "skip",
      });
    });
    const id = result.current.decisions[0].id;

    let answered;
    act(() => {
      answered = result.current.answerFollowUp(id, "bought-anyway");
    });

    expect(answered).toMatchObject({ ok: true });
    expect(result.current.decisions[0]).toMatchObject({
      id,
      outcome: "buy",
      hoursCost: 5,
      followUp: { choice: "bought-anyway" },
    });

    // A second answer is refused, and storage keeps the first.
    let again;
    act(() => {
      again = result.current.answerFollowUp(id, "regret");
    });
    expect(again).toMatchObject({ ok: false });
    expect(result.current.decisions[0].followUp?.choice).toBe("bought-anyway");
  });

  it("refuses a follow-up answer for a decision that no longer exists", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    let outcome;
    act(() => {
      outcome = result.current.answerFollowUp("missing", "still-skipped");
    });
    expect(outcome).toMatchObject({ ok: false });
  });

  it("refuses to edit a decision that no longer exists", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    let outcome;
    act(() => {
      outcome = result.current.updateDecision("missing", {
        title: "Boots",
        priceMinor: 100,
        currency: "USD",
        tagId: result.current.tags[0].id,
        outcome: "buy",
      });
    });
    expect(outcome).toMatchObject({ ok: false });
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

  describe("staying in step with storage", () => {
    const seeded = () => memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const decisionRow = (id: string, title: string) => ({
      id,
      title,
      priceMinor: 1000,
      currency: "USD",
      tagId: "t1",
      outcome: "buy",
      hourlyRateAtDecisionMinor: 2000,
      hoursCost: 0.5,
      createdAt: "2026-06-15T12:00:00.000Z",
    });

    it("keeps changes made elsewhere when this tab records a decision", async () => {
      const store = seeded();
      const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
      await waitFor(() => expect(result.current.status).toBe("ready"));
      const tagId = result.current.tags[0].id;

      // Another tab saved a decision after this one loaded.
      store.setItem(STORAGE_KEYS.decisions, JSON.stringify([decisionRow("other-tab", "From tab A")]));

      act(() => {
        result.current.recordDecision({
          title: "Mine",
          priceMinor: 2000,
          currency: "USD",
          tagId,
          outcome: "skip",
        });
      });

      expect(result.current.decisions.map((d) => d.title).sort()).toEqual(["From tab A", "Mine"]);
    });

    it("shows what storage really holds after a delete", async () => {
      const store = memoryStore({
        [STORAGE_KEYS.settings]: JSON.stringify(settings),
        [STORAGE_KEYS.decisions]: JSON.stringify([decisionRow("a", "A"), decisionRow("b", "B")]),
      });
      const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
      await waitFor(() => expect(result.current.decisions).toHaveLength(2));

      store.setItem(
        STORAGE_KEYS.decisions,
        JSON.stringify([decisionRow("a", "A"), decisionRow("b", "B"), decisionRow("c", "C")]),
      );
      act(() => {
        result.current.deleteDecision("a");
      });

      expect(result.current.decisions.map((d) => d.id).sort()).toEqual(["b", "c"]);
    });

    it("reloads when another tab changes the saved data", async () => {
      const store = seeded();
      const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
      await waitFor(() => expect(result.current.status).toBe("ready"));
      expect(result.current.decisions).toEqual([]);

      store.setItem(STORAGE_KEYS.decisions, JSON.stringify([decisionRow("x", "Elsewhere")]));
      act(() => {
        window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEYS.decisions }));
      });

      expect(result.current.decisions.map((d) => d.title)).toEqual(["Elsewhere"]);
    });

    it("reloads when the whole store is cleared, and ignores unrelated keys", async () => {
      const store = seeded();
      const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
      await waitFor(() => expect(result.current.status).toBe("ready"));
      const before = result.current;

      act(() => {
        window.dispatchEvent(new StorageEvent("storage", { key: "something-else" }));
      });
      expect(result.current).toBe(before);

      act(() => {
        window.dispatchEvent(new StorageEvent("storage", { key: null }));
      });
      expect(result.current).not.toBe(before);
    });
  });
});

describe("waiting and snoozing", () => {
  const ready = async (store: KeyValueStore) => {
    const hook = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(hook.result.current.status).toBe("ready"));
    return hook.result;
  };

  it("parks, postpones and removes an item", async () => {
    const result = await ready(memoryStore());
    const tagId = result.current.tags[0].id;
    act(() => void result.current.parkItem({ title: "Lamp", priceMinor: 3000, currency: "USD", tagId }));
    const { id } = result.current.waiting[0];
    act(() => expect(result.current.postponeWaiting(id).ok).toBe(true));
    act(() => expect(result.current.removeWaiting(id).ok).toBe(true));
    expect(result.current.waiting).toEqual([]);
  });

  it("parks and postpones for the chosen number of hours", async () => {
    const result = await ready(memoryStore());
    const tagId = result.current.tags[0].id;
    const before = Date.now();
    act(() => void result.current.parkItem({ title: "Lamp", priceMinor: 3000, currency: "USD", tagId }, 24));
    const first = result.current.waiting[0];
    const hoursAway = (at: string) => (new Date(at).getTime() - before) / 3_600_000;
    expect(hoursAway(first.askAgainAt!)).toBeGreaterThanOrEqual(24);
    expect(hoursAway(first.askAgainAt!)).toBeLessThan(24.1);
    act(() => void result.current.postponeWaiting(first.id, 168));
    expect(hoursAway(result.current.waiting[0].askAgainAt!)).toBeGreaterThanOrEqual(168);
    expect(hoursAway(result.current.waiting[0].askAgainAt!)).toBeLessThan(168.1);
  });

  it("refuses a bad item, a missing tag and an item that has gone", async () => {
    const result = await ready(memoryStore());
    const item = { title: "Lamp", priceMinor: 3000, currency: "USD" as const };
    expect(result.current.parkItem({ ...item, tagId: "gone" }).ok).toBe(false);
    expect(result.current.parkItem({ ...item, tagId: "" }).ok).toBe(false);
    expect(result.current.decideWaiting("gone", "buy").ok).toBe(false);
    expect(result.current.postponeWaiting("gone").ok).toBe(false);
    expect(result.current.snoozeFollowUp("gone").ok).toBe(false);
  });

  it("keeps an item waiting when there is no rate for its currency", async () => {
    const result = await ready(memoryStore());
    const tagId = result.current.tags[0].id;
    act(() => void result.current.parkItem({ title: "Lamp", priceMinor: 3000, currency: "EUR", tagId }));
    expect(result.current.decideWaiting(result.current.waiting[0].id, "buy").ok).toBe(false);
    expect(result.current.waiting).toHaveLength(1);
  });

  it("reports unreadable data instead of overwriting it", async () => {
    const store = memoryStore({
      [STORAGE_KEYS.waiting]: "{",
      [STORAGE_KEYS.decisions]: "{",
    });
    const result = await ready(store);
    expect(result.current.loadError).not.toBeNull();
    expect(result.current.decideWaiting("w1", "buy").ok).toBe(false);
    expect(result.current.removeWaiting("w1").ok).toBe(false);
    expect(result.current.snoozeFollowUp("d1").ok).toBe(false);
    expect(result.current.exportBackup().ok).toBe(false);
    expect(store.getItem(STORAGE_KEYS.waiting)).toBe("{");
  });
});

describe("AppDataProvider logging context", () => {
  it("carries a waiting item's context and first-considered time into the decision", async () => {
    const parked = {
      id: "w1",
      title: "Lamp",
      priceMinor: 3000,
      currency: "USD",
      tagId: "t1",
      createdAt: "2026-06-01T09:15:00.000Z",
      askAgainOn: "2026-06-04",
      context: { mood: "stressed" },
    };
    const store = memoryStore({
      [STORAGE_KEYS.settings]: JSON.stringify(settings),
      [STORAGE_KEYS.waiting]: JSON.stringify([parked]),
    });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    act(() => void result.current.decideWaiting("w1", "skip"));

    expect(result.current.decisions[0].loggedAt).toBe(parked.createdAt);
    expect(result.current.decisions[0].context).toEqual({ mood: "stressed" });
    expect(result.current.decisions[0].createdAt).not.toBe(parked.createdAt);
  });

  it("saves pay details, switches basis, and removes them", async () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(store) });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const pay = {
      grossMode: "annual",
      grossMinor: 5_200_000,
      paidHoursPerWeek: 40,
      taxPercent: 20,
      workCostsMinor: 0,
      commuteHoursPerWeek: 0,
      prepHoursPerWeek: 0,
      paidWeeksOff: 0,
      unpaidWeeksOff: 0,
    } as const;

    act(() => void result.current.savePayDetails(pay));
    expect(result.current.settings?.pay?.USD).toEqual(pay);
    act(() => void result.current.setRateBasis("net"));
    expect(result.current.settings?.basis?.USD).toBe("net");
    act(() => void result.current.removePayDetails());
    expect(result.current.settings?.pay?.USD).toBeUndefined();
    expect(result.current.settings?.basis?.USD).toBeUndefined();
  });

  it("cannot save pay details before a rate", async () => {
    const { result } = renderHook(() => useAppData(), { wrapper: wrapperFor(memoryStore()) });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    for (const action of [
      () => result.current.removePayDetails(),
      () => result.current.setRateBasis("standard"),
    ]) {
      expect(action().ok).toBe(false);
    }
  });
});
