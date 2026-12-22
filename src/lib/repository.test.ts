import { beforeEach, describe, expect, it } from "vitest";
import {
  createLocalStorageRepository,
  DEFAULT_TAG_NAMES,
  STORAGE_KEYS,
} from "./repository";
import type { Decision, Settings, Tag } from "./types";

const decision: Decision = {
  id: "d1",
  title: "Coffee",
  priceMinor: 450,
  currency: "USD",
  tagId: "t1",
  outcome: "skip",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: 0.225,
  createdAt: "2026-06-15T12:00:00.000Z",
};

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
};

describe("localStorage repository", () => {
  beforeEach(() => localStorage.clear());

  describe("decisions", () => {
    it("returns an empty list when nothing is stored", () => {
      const repo = createLocalStorageRepository(localStorage);
      expect(repo.listDecisions()).toEqual({ ok: true, value: [] });
    });

    it("saves and lists decisions in insertion order", () => {
      const repo = createLocalStorageRepository(localStorage);
      const second = { ...decision, id: "d2" };
      repo.saveDecision(decision);
      repo.saveDecision(second);
      expect(repo.listDecisions()).toEqual({ ok: true, value: [decision, second] });
    });

    it("rejects an invalid decision without storing it", () => {
      const repo = createLocalStorageRepository(localStorage);
      const result = repo.saveDecision({ ...decision, priceMinor: -5 });
      expect(result.ok).toBe(false);
      expect(repo.listDecisions()).toEqual({ ok: true, value: [] });
    });

    it("deletes a decision by id", () => {
      const repo = createLocalStorageRepository(localStorage);
      repo.saveDecision(decision);
      repo.saveDecision({ ...decision, id: "d2" });
      repo.deleteDecision("d1");
      const listed = repo.listDecisions();
      expect(listed.ok && listed.value.map((d) => d.id)).toEqual(["d2"]);
    });

    it("reports corrupt JSON explicitly instead of returning empty data", () => {
      localStorage.setItem(STORAGE_KEYS.decisions, "{not json");
      const repo = createLocalStorageRepository(localStorage);
      const result = repo.listDecisions();
      expect(result.ok).toBe(false);
    });

    it("reports schema-invalid stored data explicitly", () => {
      localStorage.setItem(
        STORAGE_KEYS.decisions,
        JSON.stringify([{ id: "x" }]),
      );
      const repo = createLocalStorageRepository(localStorage);
      expect(repo.listDecisions().ok).toBe(false);
    });

    it("reports a failed write (e.g. quota exceeded) explicitly", () => {
      const failing = {
        getItem: () => null,
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
        removeItem: () => {},
      };
      const repo = createLocalStorageRepository(failing);
      const result = repo.saveDecision(decision);
      expect(result.ok).toBe(false);
    });
  });

  describe("updating decisions", () => {
    it("replaces a saved decision in place, keeping its position", () => {
      const repo = createLocalStorageRepository(localStorage);
      const other = { ...decision, id: "d2" };
      repo.saveDecision(decision);
      repo.saveDecision(other);

      const result = repo.updateDecision({ ...decision, title: "Latte" });

      expect(result.ok).toBe(true);
      const list = repo.listDecisions();
      expect(list.ok && list.value.map((d) => d.id)).toEqual(["d1", "d2"]);
      expect(list.ok && list.value[0].title).toBe("Latte");
    });

    it("fails when the decision does not exist", () => {
      const repo = createLocalStorageRepository(localStorage);
      const result = repo.updateDecision(decision);
      expect(result.ok).toBe(false);
      expect(!result.ok && result.error).toMatch(/not found|no longer/i);
    });

    it("rejects an invalid decision and leaves storage untouched", () => {
      const repo = createLocalStorageRepository(localStorage);
      repo.saveDecision(decision);
      const result = repo.updateDecision({ ...decision, priceMinor: -5 });
      expect(result.ok).toBe(false);
      const list = repo.listDecisions();
      expect(list.ok && list.value[0].priceMinor).toBe(450);
    });
  });

  describe("settings", () => {
    it("returns null when no settings are stored", () => {
      const repo = createLocalStorageRepository(localStorage);
      expect(repo.getSettings()).toEqual({ ok: true, value: null });
    });

    it("round-trips settings", () => {
      const repo = createLocalStorageRepository(localStorage);
      repo.saveSettings(settings);
      expect(repo.getSettings()).toEqual({ ok: true, value: settings });
    });

    it("rejects invalid settings", () => {
      const repo = createLocalStorageRepository(localStorage);
      const bad = {
        activeCurrency: "XXX",
        rates: {},
      } as unknown as Settings;
      expect(repo.saveSettings(bad).ok).toBe(false);
    });

    it("reports corrupt stored settings explicitly", () => {
      localStorage.setItem(STORAGE_KEYS.settings, "oops");
      const repo = createLocalStorageRepository(localStorage);
      expect(repo.getSettings().ok).toBe(false);
    });
  });

  describe("tags", () => {
    it("seeds default tags on first read", () => {
      const repo = createLocalStorageRepository(localStorage);
      const result = repo.listTags();
      expect(result.ok && result.value.map((t) => t.name)).toEqual([
        ...DEFAULT_TAG_NAMES,
      ]);
    });

    it("persists the seeded tags so ids stay stable between reads", () => {
      const repo = createLocalStorageRepository(localStorage);
      const first = repo.listTags();
      const second = repo.listTags();
      expect(second).toEqual(first);
    });

    it("adds a custom tag", () => {
      const repo = createLocalStorageRepository(localStorage);
      const added = repo.addTag("Travel");
      expect(added.ok && added.value.name).toBe("Travel");
      const listed = repo.listTags();
      expect(listed.ok && listed.value.map((t) => t.name)).toContain("Travel");
    });

    it("rejects an empty tag name", () => {
      const repo = createLocalStorageRepository(localStorage);
      expect(repo.addTag("   ").ok).toBe(false);
    });

    it("rejects a duplicate tag name, ignoring case", () => {
      const repo = createLocalStorageRepository(localStorage);
      repo.addTag("Travel");
      expect(repo.addTag("travel").ok).toBe(false);
    });

    it("reports corrupt stored tags explicitly", () => {
      localStorage.setItem(STORAGE_KEYS.tags, "[1,2");
      const repo = createLocalStorageRepository(localStorage);
      expect(repo.listTags().ok).toBe(false);
    });

    it("keeps tag ids unique and non-empty", () => {
      const repo = createLocalStorageRepository(localStorage);
      const listed = repo.listTags();
      const tags: Tag[] = listed.ok ? listed.value : [];
      expect(new Set(tags.map((t) => t.id)).size).toBe(tags.length);
      expect(tags.every((t) => t.id.length > 0)).toBe(true);
    });
  });
});

describe("changing tags", () => {
  beforeEach(() => localStorage.clear());
  const tags = [{ id: "t1", name: "Food" }, { id: "t2", name: "Fun" }];
  const setupRepo = (used = true) => {
    const repo = createLocalStorageRepository(localStorage);
    repo.replaceAll({ settings: null, tags, decisions: used ? [decision] : [], waiting: [] });
    return repo;
  };

  it("renames, refusing blank and duplicate names", () => {
    const repo = setupRepo();
    expect(repo.renameTag("t1", " Groceries ").ok).toBe(true);
    expect(repo.renameTag("t1", "groceries").ok).toBe(true);
    expect(repo.renameTag("t1", "fun").ok).toBe(false);
    expect(repo.renameTag("t1", "  ").ok).toBe(false);
    expect(repo.renameTag("nope", "X").ok).toBe(false);
    const listed = repo.listTags();
    expect(listed.ok && listed.value[0]).toEqual({ id: "t1", name: "groceries" });
  });

  it("deletes an unused tag", () => {
    const repo = setupRepo(false);
    expect(repo.deleteTag("t1").ok).toBe(true);
    expect(repo.listTags()).toEqual({ ok: true, value: [tags[1]] });
  });

  it("needs a destination before deleting a used tag", () => {
    const repo = setupRepo();
    expect(repo.deleteTag("t1").ok).toBe(false);
    expect(repo.deleteTag("t1", "t1").ok).toBe(false);
    expect(repo.deleteTag("t1", "nope").ok).toBe(false);
    expect(repo.deleteTag("t1", "t2").ok).toBe(true);
    expect(repo.listDecisions()).toEqual({ ok: true, value: [{ ...decision, tagId: "t2" }] });
    expect(repo.listTags()).toEqual({ ok: true, value: [tags[1]] });
  });
});

describe("waiting items", () => {
  beforeEach(() => localStorage.clear());
  const item = {
    id: "w1",
    title: "Lamp",
    priceMinor: 3000,
    currency: "USD" as const,
    tagId: "t1",
    createdAt: "2026-06-15T12:00:00.000Z",
    askAgainOn: "2026-06-18",
  };

  it("saves, replaces by id and deletes", () => {
    const repo = createLocalStorageRepository(localStorage);
    repo.saveWaiting(item);
    repo.saveWaiting({ ...item, askAgainOn: "2026-06-21" });
    expect(repo.listWaiting()).toEqual({ ok: true, value: [{ ...item, askAgainOn: "2026-06-21" }] });
    repo.deleteWaiting("w1");
    expect(repo.listWaiting()).toEqual({ ok: true, value: [] });
  });

  it("rejects an invalid item and reports corrupt data", () => {
    const repo = createLocalStorageRepository(localStorage);
    expect(repo.saveWaiting({ ...item, priceMinor: 0 }).ok).toBe(false);
    localStorage.setItem(STORAGE_KEYS.waiting, "{");
    expect(repo.listWaiting().ok).toBe(false);
  });

  it("moves with its tag when the tag is deleted", () => {
    const repo = createLocalStorageRepository(localStorage);
    const tags = [{ id: "t1", name: "Food" }, { id: "t2", name: "Fun" }];
    repo.replaceAll({ settings: null, tags, decisions: [], waiting: [item] });
    expect(repo.deleteTag("t1").ok).toBe(false);
    expect(repo.deleteTag("t1", "t2").ok).toBe(true);
    const listed = repo.listWaiting();
    expect(listed.ok && listed.value[0].tagId).toBe("t2");
  });
});

describe("unreadable settings", () => {
  beforeEach(() => localStorage.clear());

  it("are never overwritten by a save", () => {
    localStorage.setItem(STORAGE_KEYS.settings, "{broken");
    const repo = createLocalStorageRepository(localStorage);
    expect(repo.saveSettings(settings).ok).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.settings)).toBe("{broken");
  });

  it("can be copied out as stored, then discarded on purpose", () => {
    localStorage.setItem(STORAGE_KEYS.settings, "{broken");
    localStorage.setItem(STORAGE_KEYS.decisions, "[]");
    const repo = createLocalStorageRepository(localStorage);

    const raw = repo.readRaw();
    expect(raw.ok && JSON.parse(raw.value)[STORAGE_KEYS.settings]).toBe("{broken");

    expect(repo.discardSettings().ok).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.settings)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.decisions)).toBe("[]");
    expect(repo.saveSettings(settings).ok).toBe(true);
  });
});
