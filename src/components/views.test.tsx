import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  createLocalStorageRepository,
  STORAGE_KEYS,
  type KeyValueStore,
} from "@/lib/repository";
import type { Decision, Settings } from "@/lib/types";
import { AppDataProvider } from "./AppDataProvider";
import { AppShell } from "./AppShell";
import { AnalyticsView, DecideView, HistoryView, OnboardingView, SettingsView } from "./views";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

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

const withProfile: Settings = { ...settings, profile: { name: "Sam", timeZone: "UTC" } };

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

describe("DecideView follow-up", () => {
  const stored = (decisions: Decision[]) =>
    memoryStore({
      [STORAGE_KEYS.settings]: JSON.stringify(withProfile),
      [STORAGE_KEYS.decisions]: JSON.stringify(decisions),
    });

  it("asks about a decision made over a week ago, saves the answer, then stops asking", async () => {
    const user = userEvent.setup();
    const store = stored([{ ...decision, outcome: "skip" }]);
    renderWith(store, <DecideView />);

    expect(await screen.findByRole("heading", { name: /looking back/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "I bought it anyway" }));

    expect(screen.queryByRole("heading", { name: /looking back/i })).toBeNull();
    const saved = JSON.parse(store.getItem(STORAGE_KEYS.decisions) ?? "[]");
    expect(saved[0]).toMatchObject({ outcome: "buy", followUp: { choice: "bought-anyway" } });
  });

  it("does not ask about a decision made today", async () => {
    const store = stored([{ ...decision, createdAt: new Date().toISOString() }]);
    renderWith(store, <DecideView />);

    expect(await screen.findByRole("button", { name: /add a new purchase/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /looking back/i })).toBeNull();
  });
});

describe("DecideView waiting", () => {
  const item = {
    id: "w1",
    title: "Lamp",
    priceMinor: 3000,
    currency: "USD",
    tagId: "t1",
    createdAt: "2026-06-01T12:00:00.000Z",
    askAgainOn: "2026-06-04",
  };

  it("asks about a due item before any follow-up, then records the choice dated now", async () => {
    const user = userEvent.setup();
    const store = memoryStore({
      [STORAGE_KEYS.settings]: JSON.stringify(withProfile),
      [STORAGE_KEYS.decisions]: JSON.stringify([decision]),
      [STORAGE_KEYS.waiting]: JSON.stringify([item]),
    });
    renderWith(store, <DecideView />);

    await screen.findByRole("heading", { name: /still thinking/i });
    expect(screen.queryByRole("heading", { name: /looking back/i })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Skip it" }));

    expect(screen.getByRole("heading", { name: /looking back/i })).toBeInTheDocument();
    expect(JSON.parse(store.getItem(STORAGE_KEYS.waiting) ?? "")).toEqual([]);
    const saved = JSON.parse(store.getItem(STORAGE_KEYS.decisions) ?? "[]");
    expect(saved[1]).toMatchObject({ title: "Lamp", outcome: "skip", hoursCost: 1.5 });
    expect(Date.now() - Date.parse(saved[1].createdAt)).toBeLessThan(60_000);
  });

  it("keeps the item waiting when the decision cannot be saved", async () => {
    const user = userEvent.setup();
    const base = memoryStore({
      [STORAGE_KEYS.settings]: JSON.stringify(withProfile),
      [STORAGE_KEYS.waiting]: JSON.stringify([item]),
    });
    const store: KeyValueStore = {
      ...base,
      setItem: (key, value) => {
        if (key === STORAGE_KEYS.decisions) throw new Error("full");
        base.setItem(key, value);
      },
    };
    renderWith(store, <DecideView />);

    await user.click(await screen.findByRole("button", { name: "Buy it" }));

    expect(screen.getByText(/could not save decision/i)).toBeInTheDocument();
    expect(JSON.parse(store.getItem(STORAGE_KEYS.waiting) ?? "")).toEqual([item]);
  });
});

describe("DecideView this week", () => {
  const render7 = (decisions: Decision[]) =>
    renderWith(
      memoryStore({
        [STORAGE_KEYS.settings]: JSON.stringify(withProfile),
        [STORAGE_KEYS.decisions]: JSON.stringify(decisions),
      }),
      <DecideView />,
    );

  it("sums up the last 7 days without opening Analytics", async () => {
    render7([{ ...decision, outcome: "skip", createdAt: new Date().toISOString() }]);
    const week = within(await screen.findByRole("region", { name: "Last 7 days" }));
    expect(week.getByRole("group", { name: "Saved" })).toHaveTextContent("$12.5038m of work");
    expect(week.getByRole("group", { name: "Spent" })).toHaveTextContent("$0.00");
    expect(week.getByRole("group", { name: "Skip rate" })).toHaveTextContent("100%");
    expect(week.getByRole("link", { name: "See all analytics" })).toHaveAttribute("href", "/analytics");
  });

  it("shows zeros, and leaves out older decisions, when the week is empty", async () => {
    render7([decision]);
    const week = within(await screen.findByRole("region", { name: "Last 7 days" }));
    expect(week.getByRole("group", { name: "Spent" })).toHaveTextContent("$0.00");
    expect(week.queryByRole("group", { name: "Skip rate" })).toBeNull();
    expect(week.queryByRole("group", { name: "Top spending tag" })).toBeNull();
  });
});

describe("savings goal", () => {
  const goals = { USD: { name: "Trip", targetMinor: 5000, since: "2026-01-01T00:00:00.000Z" } };

  it("shows progress on Decide, with the hours of work still to go", async () => {
    renderWith(
      memoryStore({
        [STORAGE_KEYS.settings]: JSON.stringify({ ...withProfile, goals }),
        [STORAGE_KEYS.decisions]: JSON.stringify([{ ...decision, outcome: "skip" }]),
      }),
      <DecideView />,
    );
    const goal = await screen.findByRole("region", { name: "Goal: Trip" });
    expect(goal).toHaveTextContent("$12.50 of $50.00 skipped. $37.50 to go, 1h 53m of work.");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1250");
  });

  it("is set and removed in Settings", async () => {
    const user = userEvent.setup();
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(withProfile) });
    renderWith(store, <SettingsView />);
    const stored = () => JSON.parse(store.getItem(STORAGE_KEYS.settings) ?? "{}").goals;

    await user.type(await screen.findByLabelText("Goal name"), "Trip");
    await user.type(screen.getByLabelText("Target amount (USD)"), "50");
    await user.click(screen.getByRole("button", { name: "Set goal" }));
    expect(stored().USD.items).toMatchObject([{ name: "Trip", targetMinor: 5000 }]);

    await user.click(screen.getByRole("button", { name: "Remove Trip" }));
    await user.click(screen.getByRole("button", { name: "Confirm removing Trip" }));
    expect(stored()).toEqual({});
  });
});

describe("DecideView", () => {
  it("shows the decision form once data has loaded", async () => {
    renderWith(
      memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) }),
      <DecideView />,
    );
    expect(await screen.findByRole("button", { name: /add a new purchase/i })).toBeInTheDocument();
  });

  it("records a decision end to end and stores it", async () => {
    const user = userEvent.setup();
    const store = memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) });
    renderWith(store, <DecideView />);

    await user.click(await screen.findByRole("button", { name: /add a new purchase/i }));
    await user.type(screen.getByLabelText(/what is it/i), "Shoes{Enter}");
    await user.type(screen.getByLabelText(/price/i), "100{Enter}");
    for (const name of ["Food", "Yes, today", "Continue", "Skip"]) {
      await user.click(screen.getByRole("button", { name }));
    }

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

    await user.type(await screen.findByLabelText(/your name/i), "Sam");
    await user.type(screen.getByLabelText(/hourly rate/i), "30");
    await user.click(screen.getByRole("button", { name: "Save settings" }));

    await waitFor(() =>
      expect(JSON.parse(store.getItem(STORAGE_KEYS.settings)!).rates.USD.hourlyRateMinor).toBe(
        3000,
      ),
    );
  });
});

describe("OnboardingView and AppShell", () => {
  it("asks a new user for name, time zone and pay before anything else", async () => {
    renderWith(memoryStore(), <AppShell><p>The page</p></AppShell>);

    expect(await screen.findByRole("heading", { name: /welcome to time-cost/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/your name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/time zone/i)).toBeInTheDocument();
    expect(screen.queryByText("The page")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("shows the app once setup is saved, with the derived hourly rate stored", async () => {
    const user = userEvent.setup();
    const store = memoryStore();
    renderWith(store, <AppShell><p>The page</p></AppShell>);

    await user.type(await screen.findByLabelText(/your name/i), "Sam");
    await user.selectOptions(screen.getByLabelText(/time zone/i), "Asia/Tokyo");
    await user.click(screen.getByRole("radio", { name: /per month/i }));
    await user.type(screen.getByLabelText(/monthly income/i), "3500");
    const days = screen.getByLabelText(/working days per month/i);
    await user.clear(days);
    await user.type(days, "21");
    expect(screen.getByText(/\$20\.83 per hour/)).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Full time" }));
    await user.click(screen.getByRole("button", { name: "Get started" }));

    expect(await screen.findByText("The page")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
    const saved = JSON.parse(store.getItem(STORAGE_KEYS.settings)!);
    expect(saved.profile).toEqual({ name: "Sam", timeZone: "Asia/Tokyo", workType: "full" });
    expect(saved.rates.USD.hourlyRateMinor).toBe(2083);
  });

  it("skips setup for a user who already has a profile", async () => {
    renderWith(
      memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(withProfile) }),
      <AppShell><p>The page</p></AppShell>,
    );
    expect(await screen.findByText("The page")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /welcome/i })).not.toBeInTheDocument();
  });

  it("asks existing users who saved a rate before profiles existed to finish setup", async () => {
    renderWith(
      memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(settings) }),
      <OnboardingView />,
    );
    // Their saved rate is kept in the form, so they only add the new details.
    expect(await screen.findByLabelText(/hourly rate/i)).toHaveValue("20.00");
  });

  it("greets a returning user by name on the Decide page", async () => {
    renderWith(
      memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(withProfile) }),
      <DecideView />,
    );
    expect(await screen.findByText("Hi, Sam.")).toBeInTheDocument();
  });

  it("keeps a status region in the page once data is ready, with no stale loading text", async () => {
    renderWith(memoryStore({ [STORAGE_KEYS.settings]: JSON.stringify(withProfile) }), <HistoryView />);
    expect(await screen.findByRole("group", { name: "Decision history" })).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
  });
});

describe("OnboardingView with unreadable settings", () => {
  it("offers to save the data or start over, and only discards once confirmed", async () => {
    const user = userEvent.setup();
    const store = memoryStore({ [STORAGE_KEYS.settings]: "{broken" });
    renderWith(store, <OnboardingView />);

    expect(await screen.findByRole("button", { name: /download stored data/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/your name/i)).toBeNull();

    await user.click(screen.getByRole("button", { name: /start over/i }));
    expect(store.getItem(STORAGE_KEYS.settings)).toBe("{broken");
    await user.click(screen.getByRole("button", { name: /delete my settings/i }));

    expect(store.getItem(STORAGE_KEYS.settings)).toBeNull();
    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
  });
});
