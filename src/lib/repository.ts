import { z } from "zod";
import type { BackupData } from "./backup";
import { newId } from "./id";
import { fail, ok, type Result } from "./result";
import { decisionSchema, settingsSchema, tagSchema, waitingSchema } from "./schemas";
import type { Decision, Settings, Tag, WaitingItem } from "./types";

export const STORAGE_KEYS = {
  decisions: "timecost.decisions.v1",
  settings: "timecost.settings.v1",
  tags: "timecost.tags.v1",
  waiting: "timecost.waiting.v1",
} as const;

export const DEFAULT_TAG_NAMES = [
  "Rent",
  "Bills",
  "Food",
  "Entertainment",
  "Eating out",
] as const;

/** Minimal storage surface, so tests and other backends can stand in for localStorage. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Persistence boundary. Swap the implementation to change where data lives. */
export interface Repository {
  listDecisions(): Result<Decision[]>;
  saveDecision(decision: Decision): Result<Decision>;
  /** Replaces the saved decision with the same id, keeping its place in the list. */
  updateDecision(decision: Decision): Result<Decision>;
  /** Replaces several saved decisions in one write. */
  updateDecisions(decisions: readonly Decision[]): Result<void>;
  deleteDecision(id: string): Result<void>;
  listWaiting(): Result<WaitingItem[]>;
  /** Adds a parked item, or replaces the one with the same id. */
  saveWaiting(item: WaitingItem): Result<WaitingItem>;
  deleteWaiting(id: string): Result<void>;
  getSettings(): Result<Settings | null>;
  /** Refuses while the stored settings cannot be read, so they are not lost. */
  saveSettings(settings: Settings): Result<Settings>;
  /** Everything stored, exactly as it is, so unreadable data can still be kept. */
  readRaw(): Result<string>;
  /** Deletes only the settings. For when they cannot be read and the user chooses to start over. */
  discardSettings(): Result<void>;
  listTags(): Result<Tag[]>;
  addTag(name: string): Result<Tag>;
  renameTag(id: string, name: string): Result<Tag>;
  /** A tag in use needs `moveTo`, the tag that takes over its decisions. */
  deleteTag(id: string, moveTo?: string): Result<void>;
  /** Swaps everything stored for `data`. On failure the old data is put back. */
  replaceAll(data: BackupData): Result<void>;
}

const decisionsSchema = z.array(decisionSchema);
const tagsSchema = z.array(tagSchema);
const waitingListSchema = z.array(waitingSchema);

function read<T>(
  store: KeyValueStore,
  key: string,
  schema: z.ZodType<T>,
  label: string,
): Result<T | null> {
  let raw: string | null;
  try {
    raw = store.getItem(key);
  } catch {
    return fail(`Could not read saved ${label}.`);
  }
  if (raw === null) return ok(null);

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail(`Saved ${label} are corrupted and could not be read.`);
  }
  const parsed = schema.safeParse(json);
  return parsed.success
    ? ok(parsed.data)
    : fail(`Saved ${label} are invalid and could not be read.`);
}

function write(
  store: KeyValueStore,
  key: string,
  value: unknown,
  label: string,
): Result<void> {
  try {
    store.setItem(key, JSON.stringify(value));
    return ok(undefined);
  } catch {
    return fail(`Could not save ${label}. Browser storage may be full or blocked.`);
  }
}

export function createLocalStorageRepository(store: KeyValueStore): Repository {
  const loadDecisions = () =>
    read(store, STORAGE_KEYS.decisions, decisionsSchema, "decisions");

  const loadWaiting = (): Result<WaitingItem[]> => {
    const stored = read(store, STORAGE_KEYS.waiting, waitingListSchema, "waiting items");
    return stored.ok ? ok(stored.value ?? []) : stored;
  };

  const loadTags = (): Result<Tag[]> => {
    const stored = read(store, STORAGE_KEYS.tags, tagsSchema, "tags");
    if (!stored.ok) return stored;
    if (stored.value !== null) return ok(stored.value);

    const seeded = DEFAULT_TAG_NAMES.map((name) => ({ id: newId(), name }));
    const saved = write(store, STORAGE_KEYS.tags, seeded, "tags");
    return saved.ok ? ok(seeded) : saved;
  };

  return {
    listDecisions() {
      const stored = loadDecisions();
      if (!stored.ok) return stored;
      return ok(stored.value ?? []);
    },

    saveDecision(decision) {
      const parsed = decisionSchema.safeParse(decision);
      if (!parsed.success) {
        return fail(parsed.error.issues[0]?.message ?? "Invalid decision.");
      }
      const stored = loadDecisions();
      if (!stored.ok) return stored;
      const next = [...(stored.value ?? []), parsed.data];
      const saved = write(store, STORAGE_KEYS.decisions, next, "decision");
      return saved.ok ? ok(parsed.data) : saved;
    },

    updateDecision(decision) {
      const parsed = decisionSchema.safeParse(decision);
      if (!parsed.success) {
        return fail(parsed.error.issues[0]?.message ?? "Invalid decision.");
      }
      const stored = loadDecisions();
      if (!stored.ok) return stored;
      const current = stored.value ?? [];
      if (!current.some((d) => d.id === parsed.data.id)) {
        return fail("That decision was not found. It may have been deleted in another tab.");
      }
      const next = current.map((d) => (d.id === parsed.data.id ? parsed.data : d));
      const saved = write(store, STORAGE_KEYS.decisions, next, "decision");
      return saved.ok ? ok(parsed.data) : saved;
    },

    updateDecisions(decisions) {
      const parsed = decisionsSchema.safeParse(decisions);
      if (!parsed.success) {
        return fail(parsed.error.issues[0]?.message ?? "Invalid decision.");
      }
      const stored = loadDecisions();
      if (!stored.ok) return stored;
      const changed = new Map(parsed.data.map((d) => [d.id, d]));
      const next = (stored.value ?? []).map((d) => changed.get(d.id) ?? d);
      return write(store, STORAGE_KEYS.decisions, next, "decisions");
    },

    deleteDecision(id) {
      const stored = loadDecisions();
      if (!stored.ok) return stored;
      const next = (stored.value ?? []).filter((d) => d.id !== id);
      return write(store, STORAGE_KEYS.decisions, next, "decisions");
    },

    listWaiting: loadWaiting,

    saveWaiting(item) {
      const parsed = waitingSchema.safeParse(item);
      if (!parsed.success) {
        return fail(parsed.error.issues[0]?.message ?? "Invalid item.");
      }
      const stored = loadWaiting();
      if (!stored.ok) return stored;
      const exists = stored.value.some((w) => w.id === parsed.data.id);
      const next = exists
        ? stored.value.map((w) => (w.id === parsed.data.id ? parsed.data : w))
        : [...stored.value, parsed.data];
      const saved = write(store, STORAGE_KEYS.waiting, next, "waiting item");
      return saved.ok ? ok(parsed.data) : saved;
    },

    deleteWaiting(id) {
      const stored = loadWaiting();
      if (!stored.ok) return stored;
      const next = stored.value.filter((w) => w.id !== id);
      return write(store, STORAGE_KEYS.waiting, next, "waiting items");
    },

    getSettings() {
      return read(store, STORAGE_KEYS.settings, settingsSchema, "settings");
    },

    saveSettings(settings) {
      const parsed = settingsSchema.safeParse(settings);
      if (!parsed.success) {
        return fail(parsed.error.issues[0]?.message ?? "Invalid settings.");
      }
      const current = read(store, STORAGE_KEYS.settings, settingsSchema, "settings");
      if (!current.ok) return current;
      const saved = write(store, STORAGE_KEYS.settings, parsed.data, "settings");
      return saved.ok ? ok(parsed.data) : saved;
    },

    readRaw() {
      try {
        const entries = Object.values(STORAGE_KEYS).map((key) => [key, store.getItem(key)]);
        return ok(JSON.stringify(Object.fromEntries(entries)));
      } catch {
        return fail("Could not read the stored data.");
      }
    },

    discardSettings() {
      try {
        store.removeItem(STORAGE_KEYS.settings);
        return ok(undefined);
      } catch {
        return fail("Could not delete the settings.");
      }
    },

    listTags: loadTags,

    replaceAll(data) {
      const keys = Object.values(STORAGE_KEYS);
      const next: Record<string, unknown> = {
        [STORAGE_KEYS.settings]: data.settings,
        [STORAGE_KEYS.tags]: data.tags,
        [STORAGE_KEYS.decisions]: data.decisions,
        [STORAGE_KEYS.waiting]: data.waiting,
      };
      let previous: [string, string | null][];
      try {
        previous = keys.map((key) => [key, store.getItem(key)]);
      } catch {
        return fail("Could not read the current data, so nothing was changed.");
      }
      try {
        for (const key of keys) {
          if (next[key] === null) store.removeItem(key);
          else store.setItem(key, JSON.stringify(next[key]));
        }
        return ok(undefined);
      } catch {
        try {
          // Clear first, so the old values have room to fit again.
          keys.forEach((key) => store.removeItem(key));
          for (const [key, value] of previous) {
            if (value !== null) store.setItem(key, value);
          }
        } catch {
          return fail("Restoring failed and the old data could not be put back. Keep your save file.");
        }
        return fail("Could not restore the save file. Browser storage may be full or blocked.");
      }
    },

    renameTag(id, name) {
      const parsed = tagSchema.safeParse({ id, name });
      if (!parsed.success) {
        return fail(parsed.error.issues[0]?.message ?? "Invalid tag.");
      }
      const existing = loadTags();
      if (!existing.ok) return existing;
      if (!existing.value.some((t) => t.id === id)) return fail("That tag was not found.");
      const lower = parsed.data.name.toLowerCase();
      if (existing.value.some((t) => t.id !== id && t.name.toLowerCase() === lower)) {
        return fail(`A tag named "${parsed.data.name}" already exists.`);
      }
      const next = existing.value.map((t) => (t.id === id ? parsed.data : t));
      const saved = write(store, STORAGE_KEYS.tags, next, "tags");
      return saved.ok ? ok(parsed.data) : saved;
    },

    deleteTag(id, moveTo) {
      const tags = loadTags();
      if (!tags.ok) return tags;
      if (!tags.value.some((t) => t.id === id)) return fail("That tag was not found.");
      const stored = loadDecisions();
      if (!stored.ok) return stored;
      const decisions = stored.value ?? [];
      const waiting = loadWaiting();
      if (!waiting.ok) return waiting;
      const parkedUse = waiting.value.some((w) => w.tagId === id);
      if (parkedUse || decisions.some((d) => d.tagId === id)) {
        if (!moveTo || moveTo === id || !tags.value.some((t) => t.id === moveTo)) {
          return fail("Choose a tag to move its decisions to.");
        }
        const moved = decisions.map((d) => (d.tagId === id ? { ...d, tagId: moveTo } : d));
        // Moved first: if the next write fails, nothing points at a missing tag.
        const saved = write(store, STORAGE_KEYS.decisions, moved, "decisions");
        if (!saved.ok) return saved;
        if (parkedUse) {
          const parked = waiting.value.map((w) => (w.tagId === id ? { ...w, tagId: moveTo } : w));
          const savedParked = write(store, STORAGE_KEYS.waiting, parked, "waiting items");
          if (!savedParked.ok) return savedParked;
        }
      }
      return write(store, STORAGE_KEYS.tags, tags.value.filter((t) => t.id !== id), "tags");
    },

    addTag(name) {
      const parsed = tagSchema.safeParse({ id: newId(), name });
      if (!parsed.success) {
        return fail(parsed.error.issues[0]?.message ?? "Invalid tag.");
      }
      const existing = loadTags();
      if (!existing.ok) return existing;
      const lower = parsed.data.name.toLowerCase();
      if (existing.value.some((t) => t.name.toLowerCase() === lower)) {
        return fail(`A tag named "${parsed.data.name}" already exists.`);
      }
      const saved = write(
        store,
        STORAGE_KEYS.tags,
        [...existing.value, parsed.data],
        "tags",
      );
      return saved.ok ? ok(parsed.data) : saved;
    },
  };
}
