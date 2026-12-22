import type { Page } from "@playwright/test";

/** Storage keys the app reads. Mirrors STORAGE_KEYS in src/lib/repository.ts. */
const KEYS = {
  settings: "timecost.settings.v1",
  tags: "timecost.tags.v1",
  decisions: "timecost.decisions.v1",
  waiting: "timecost.waiting.v1",
} as const;

export const TAGS = [
  { id: "t-food", name: "Food" },
  { id: "t-fun", name: "Entertainment" },
  { id: "t-bills", name: "Bills" },
];

type Currency = "USD" | "EUR";

export interface SeedSettings {
  activeCurrency: Currency;
  rates: Partial<Record<Currency, { hourlyRateMinor: number; source: { mode: "hourly" } }>>;
  profile?: { name: string; timeZone: string };
}

/**
 * $20/hour in USD and €15/hour in EUR, with USD selected, for a user who has
 * finished first-use setup. The zone is UTC so date maths in tests is exact.
 */
export const SETTINGS: SeedSettings = {
  activeCurrency: "USD",
  rates: {
    USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } },
    EUR: { hourlyRateMinor: 1500, source: { mode: "hourly" } },
  },
  profile: { name: "Sam", timeZone: "UTC" },
};

/** The calendar date, as "YYYY-MM-DD" in UTC, `daysAgo` days before now. */
export function utcDay(daysAgo = 0): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

export interface SeedDecision {
  id: string;
  title: string;
  priceMinor: number;
  currency: Currency;
  tagId: string;
  outcome: "buy" | "skip";
  hourlyRateAtDecisionMinor: number;
  hoursCost: number;
  createdAt: string;
  loggedAt?: string;
  context?: Record<string, string>;
}

/** Builds a saved decision made `daysAgo` days before now. */
export function decision(input: {
  id: string;
  title: string;
  priceMinor: number;
  tagId: string;
  outcome: "buy" | "skip";
  daysAgo: number;
  currency?: Currency;
  /** Whether it has a real logging time, the same moment as the decision. */
  loggedAt?: boolean;
  context?: Record<string, string>;
}): SeedDecision {
  const currency = input.currency ?? "USD";
  const rate = SETTINGS.rates[currency]!.hourlyRateMinor;
  return {
    id: input.id,
    title: input.title,
    priceMinor: input.priceMinor,
    currency,
    tagId: input.tagId,
    outcome: input.outcome,
    hourlyRateAtDecisionMinor: rate,
    hoursCost: input.priceMinor / rate,
    createdAt: new Date(Date.now() - input.daysAgo * 86_400_000).toISOString(),
    ...(input.loggedAt
      ? { loggedAt: new Date(Date.now() - input.daysAgo * 86_400_000).toISOString() }
      : {}),
    ...(input.context ? { context: input.context } : {}),
  };
}

/**
 * Puts data into localStorage before the app first loads. Each key is only
 * written when it is still empty, so a reload keeps whatever the test changed.
 */
export async function seed(
  page: Page,
  data: { settings?: SeedSettings; tags?: typeof TAGS; decisions?: SeedDecision[]; waiting?: object[] },
): Promise<void> {
  await page.addInitScript(
    ({ keys, values }) => {
      for (const [name, value] of Object.entries(values)) {
        const key = keys[name as keyof typeof keys];
        if (value !== undefined && window.localStorage.getItem(key) === null) {
          window.localStorage.setItem(key, JSON.stringify(value));
        }
      }
    },
    {
      keys: KEYS,
      values: { settings: data.settings, tags: data.tags, decisions: data.decisions, waiting: data.waiting },
    },
  );
}

/** Decisions spread over time and two currencies, used by the analytics and a11y specs. */
export function sampleDecisions(): SeedDecision[] {
  return [
    decision({ id: "d-skip", title: "Headphones", priceMinor: 10000, tagId: "t-fun", outcome: "skip", daysAgo: 2 }),
    decision({ id: "d-buy", title: "Lunch", priceMinor: 2000, tagId: "t-food", outcome: "buy", daysAgo: 1 }),
    decision({ id: "d-old", title: "Old laptop", priceMinor: 100000, tagId: "t-fun", outcome: "buy", daysAgo: 100 }),
    decision({ id: "d-eur", title: "Book", priceMinor: 1500, tagId: "t-fun", outcome: "buy", daysAgo: 3, currency: "EUR" }),
  ];
}
