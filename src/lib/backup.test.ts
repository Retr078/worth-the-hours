import { beforeEach, describe, expect, it } from "vitest";
import { createBackup, MAX_BACKUP_CHARS, MAX_BACKUP_ITEMS, parseBackup, type BackupData } from "./backup";
import { createLocalStorageRepository, STORAGE_KEYS, type KeyValueStore } from "./repository";

const data: BackupData = {
  settings: {
    activeCurrency: "USD",
    rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
    profile: { name: "Sam", timeZone: "UTC" },
  },
  tags: [{ id: "t1", name: "Food" }],
  decisions: [
    {
      id: "d1",
      title: "Coffee",
      priceMinor: 450,
      currency: "USD",
      tagId: "t1",
      outcome: "skip",
      hourlyRateAtDecisionMinor: 2000,
      hoursCost: 0.225,
      createdAt: "2026-06-15T12:00:00.000Z",
    },
  ],
  waiting: [
    {
      id: "w1",
      title: "Lamp",
      priceMinor: 3000,
      currency: "USD",
      tagId: "t1",
      createdAt: "2026-06-15T12:00:00.000Z",
      askAgainOn: "2026-06-18",
    },
  ],
};
const now = new Date("2026-07-01T00:00:00.000Z");

describe("save file", () => {
  beforeEach(() => localStorage.clear());

  it("still reads a save file made before waiting items existed", () => {
    const old = JSON.parse(createBackup(data, now));
    delete old.waiting;
    const parsed = parseBackup(JSON.stringify(old));
    expect(parsed.ok && parsed.value.waiting).toEqual([]);
  });

  it("round-trips everything through text", () => {
    const parsed = parseBackup(createBackup(data, now));
    expect(parsed).toEqual({
      ok: true,
      value: { ...data, app: "time-cost", version: 1, exportedAt: now.toISOString() },
    });
  });

  it("can restore a history that fills browser storage, in any script", () => {
    const decisions = Array.from({ length: 16_000 }, (_, i) => ({
      ...data.decisions[0],
      id: `d${i}`,
      title: "コーヒー豆を一袋",
    }));
    const text = createBackup({ ...data, decisions }, now);
    expect(new Blob([text]).size).toBeLessThanOrEqual(MAX_BACKUP_CHARS);
    expect(parseBackup(text).ok).toBe(true);
  });

  it.each([
    ["not JSON", "hello"],
    ["another app's file", JSON.stringify({ hello: 1 })],
    ["a newer version", JSON.stringify({ ...JSON.parse(createBackup(data, now)), version: 2 })],
    [
      "one bad decision",
      createBackup({ ...data, decisions: [{ ...data.decisions[0], priceMinor: -1 }] }, now),
    ],
    [
      "repeated ids",
      createBackup({ ...data, decisions: [data.decisions[0], data.decisions[0]] }, now),
    ],
    ["an oversized file", " ".repeat(MAX_BACKUP_CHARS + 1)],
  ])("rejects %s", (_name, text) => {
    expect(parseBackup(text).ok).toBe(false);
  });

  it("replaces all stored data", () => {
    const repo = createLocalStorageRepository(localStorage);
    repo.addTag("Old tag");
    expect(repo.replaceAll(data).ok).toBe(true);
    expect(repo.listTags()).toEqual({ ok: true, value: data.tags });
    expect(repo.listDecisions()).toEqual({ ok: true, value: data.decisions });
    expect(repo.getSettings()).toEqual({ ok: true, value: data.settings });
  });

  it("clears settings when the file has none", () => {
    const repo = createLocalStorageRepository(localStorage);
    repo.saveSettings(data.settings!);
    repo.replaceAll({ ...data, settings: null });
    expect(repo.getSettings()).toEqual({ ok: true, value: null });
  });

  it("restores the old data when a write fails part way", () => {
    const map = new Map<string, string>([[STORAGE_KEYS.tags, "[]"]]);
    let failed = false;
    const store: KeyValueStore = {
      getItem: (key) => map.get(key) ?? null,
      removeItem: (key) => void map.delete(key),
      setItem: (key, value) => {
        if (key === STORAGE_KEYS.decisions && !failed) {
          failed = true;
          throw new Error("quota");
        }
        map.set(key, value);
      },
    };
    const result = createLocalStorageRepository(store).replaceAll(data);
    expect(result.ok).toBe(false);
    expect([...map]).toEqual([[STORAGE_KEYS.tags, "[]"]]);
  });
});

describe("hostile save files", () => {
  const withDecision = (change: object) =>
    createBackup({ ...data, decisions: [{ ...data.decisions[0], ...change }] }, now);

  it.each(["1999-12-31T23:59:59.000Z", "9999-12-31T00:00:00.000Z"])("rejects a decision dated %s", (createdAt) => {
    expect(parseBackup(withDecision({ createdAt })).ok).toBe(false);
  });

  it("rejects a waiting item from the far future", () => {
    const text = createBackup({ ...data, waiting: [{ ...data.waiting[0], createdAt: "9999-01-01T00:00:00.000Z" }] }, now);
    expect(parseBackup(text).ok).toBe(false);
  });

  it.each(["decisions", "tags", "waiting"])("rejects too many %s without checking each one", (key) => {
    const file = JSON.parse(createBackup(data, now));
    file[key] = new Array(MAX_BACKUP_ITEMS + 1).fill(1);
    expect(parseBackup(JSON.stringify(file)).ok).toBe(false);
  });
});
