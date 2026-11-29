import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  createLocalStorageRepository,
  STORAGE_KEYS,
  type KeyValueStore,
} from "@/lib/repository";
import type { Decision, Settings } from "@/lib/types";
import { AppDataProvider } from "./AppDataProvider";
import { AnalyticsView, DecideView, HistoryView, SettingsView } from "./views";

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

const decision: Decision = {
  id: "d1",
  title: "Lunch",
  priceMinor: 1250,
  currency: "USD",
  tagId: "t1",
  outcome: "buy",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: 0.625,
  createdAt: new Date(2026, 5, 15, 12).toISOString(),
};

function renderWith(store: KeyValueStore, ui: React.ReactNode) {
  return render(
    <AppDataProvider repository={createLocalStorageRepository(store)}>{ui}</AppDataProvider>,
  );
}

describe("DecideView", () => {
  it("shows the decision form once data has loaded", async () => {
    renderWith(
      memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) }),
      <DecideView />,
    );
    expect(await screen.findByRole("button", { name: /skip/i })).toBeInTheDocument();
  });

  it("records a decision end to end and stores it", async () => {
    const user = userEvent.setup();
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    renderWith(store, <DecideView />);

    await user.type(await screen.findByLabelText(/what is it/i), "Shoes");
    await user.type(screen.getByLabelText(/price/i), "100");
    await user.selectOptions(
      screen.getByLabelText(/^tag$/i),
      screen.getByRole("option", { name: "Food" }),
    );
    await user.click(screen.getByRole("button", { name: /skip/i }));

    await waitFor(() =>
      expect(JSON.parse(store.getItem(STORAGE_KEYS.decisions) ?? "[]")).toHaveLength(1),
    );
  });
});

describe("HistoryView", () => {
  it("lists saved decisions and deletes one", async () => {
    const user = userEvent.setup();
    const store = memoryStore({ [STORAGE_KEYS.decisions]: JSON.stringify([decision]) });
    renderWith(store, <HistoryView />);

    expect(await screen.findByText("Lunch")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /delete lunch/i }));
    await user.click(screen.getByRole("button", { name: "Yes, delete" }));

    expect(await screen.findByText(/no decisions yet/i)).toBeInTheDocument();
    expect(JSON.parse(store.getItem(STORAGE_KEYS.decisions)!)).toEqual([]);
  });

  it("shows a visible error when saved data cannot be read", async () => {
    renderWith(memoryStore({ [STORAGE_KEYS.decisions]: "{broken" }), <HistoryView />);
    const message = await screen.findByText(/could not be read/i);
    expect(message.closest('[role="alert"]')).not.toBeNull();
  });
});

describe("AnalyticsView", () => {
  it("shows totals from saved decisions in the remembered currency", async () => {
    const recent = { ...decision, createdAt: new Date().toISOString() };
    const store = memoryStore({
      [STORAGE_KEYS.settings]: JSON.stringify(settings),
      [STORAGE_KEYS.decisions]: JSON.stringify([recent]),
    });
    renderWith(store, <AnalyticsView />);

    expect(await screen.findByRole("heading", { name: /analytics/i })).toBeInTheDocument();
    const spent = await screen.findByRole("group", { name: "Spent" });
    expect(spent).toHaveTextContent("$12.50");
  });

  it("shows a visible error when saved data cannot be read", async () => {
    renderWith(memoryStore({ [STORAGE_KEYS.decisions]: "{broken" }), <AnalyticsView />);
    const message = await screen.findByText(/could not be read/i);
    expect(message.closest('[role="alert"]')).not.toBeNull();
  });
});

describe("SettingsView", () => {
  it("saves a rate through the provider", async () => {
    const user = userEvent.setup();
    const store = memoryStore();
    renderWith(store, <SettingsView />);

    await user.type(await screen.findByLabelText(/hourly rate/i), "30");
    await user.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(JSON.parse(store.getItem(STORAGE_KEYS.settings)!).rates.USD.hourlyRateMinor).toBe(
        3000,
      ),
    );
  });
});
