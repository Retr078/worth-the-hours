"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { buildDecision, rebuildDecision, type DecisionInput } from "@/lib/decision";
import { applyFollowUp, snoozeFollowUp, type FollowUpChoice } from "@/lib/followup";
import { buildWaiting, postponeWaiting, type WaitHours, type WaitingInput } from "@/lib/waiting";
import {
  createLocalStorageRepository,
  STORAGE_KEYS,
  type Repository,
} from "@/lib/repository";
import {
  beforeBills,
  keepRates,
  recalculate,
  removeBill,
  upsertBill,
  withBasis,
  withoutPay,
  withPay,
} from "@/lib/bills";
import { createBackup, type BackupData } from "@/lib/backup";
import type { Currency } from "@/lib/currency";
import { newId } from "@/lib/id";
import {
  withGoal,
  withoutGoal,
  withSelectedGoal,
  type GoalFormValues,
} from "@/lib/goal";
import { fail, ok, type Result } from "@/lib/result";
import { timeZoneFor, withActiveCurrency } from "@/lib/settings";
import type {
  Bill,
  Decision,
  Outcome,
  PayDetails,
  RateBasis,
  Settings,
  Tag,
  WaitingItem,
} from "@/lib/types";

interface Snapshot {
  status: "loading" | "ready";
  settings: Settings | null;
  tags: Tag[];
  decisions: Decision[];
  waiting: WaitingItem[];
  loadError: string | null;
  /** The stored settings exist but cannot be read. */
  settingsUnreadable: boolean;
}

export interface AppActions {
  saveSettings(settings: Settings): Result<Settings>;
  /** Remembers the currency used for logging purchases. */
  setActiveCurrency(currency: Currency): Result<Settings>;
  addTag(name: string): Result<Tag>;
  renameTag(id: string, name: string): Result<Tag>;
  deleteTag(id: string, moveTo?: string): Result<void>;
  recordDecision(input: DecisionInput): Result<Decision>;
  /** Edits a saved decision. Its id, date and (same-currency) rate snapshot are kept. */
  updateDecision(id: string, input: DecisionInput): Result<Decision>;
  /** Records how a past decision turned out. "Bought anyway" turns a skip into a buy. */
  answerFollowUp(id: string, choice: FollowUpChoice): Result<Decision>;
  /** "Ask me later": puts a follow-up off for a few days. */
  snoozeFollowUp(id: string): Result<Decision>;
  deleteDecision(id: string): Result<void>;
  /** "Wait": parks an item without counting it as spent or saved. */
  parkItem(input: WaitingInput, hours?: WaitHours): Result<WaitingItem>;
  /** Buys or skips a parked item, dated now at the current rate. */
  decideWaiting(id: string, outcome: Outcome): Result<Decision>;
  postponeWaiting(id: string, hours?: WaitHours): Result<WaitingItem>;
  removeWaiting(id: string): Result<void>;
  /** Adds a monthly bill, or replaces the one with the same id. */
  saveBill(bill: Bill): Result<Settings>;
  removeBill(id: string): Result<Settings>;
  /** Pay details for the true net rate, in the active currency. */
  savePayDetails(pay: PayDetails): Result<Settings>;
  removePayDetails(): Result<Settings>;
  /** Chooses which rate measures purchases in the active currency. */
  setRateBasis(basis: RateBasis): Result<Settings>;
  /** Adds a savings goal in the active currency, or changes the one with its id. */
  saveGoal(values: GoalFormValues): Result<Settings>;
  selectGoal(id: string): Result<Settings>;
  removeGoal(id: string): Result<Settings>;
  /** Settles decisions made before any bills: recalculate them or keep them. */
  /** The value is how many could not be changed and are still waiting. */
  resolveBeforeBills(recalculateThem: boolean): Result<number>;
  /** The text of a save file holding everything stored. */
  exportBackup(): Result<string>;
  /** Replaces everything stored with the contents of a save file. */
  importBackup(data: BackupData): Result<void>;
  /** The stored text of everything, readable or not. */
  exportRaw(): Result<string>;
  discardSettings(): Result<void>;
}

export interface AppData extends Snapshot, AppActions {}

const NOT_READY = "Storage is not ready yet. Please try again in a moment.";

const initial: Snapshot = {
  status: "loading",
  settings: null,
  tags: [],
  decisions: [],
  waiting: [],
  loadError: null,
  settingsUnreadable: false,
};

function load(repo: Repository): Snapshot {
  const settings = repo.getSettings();
  const tags = repo.listTags();
  const decisions = repo.listDecisions();
  const waiting = repo.listWaiting();
  const firstError = [settings, tags, decisions, waiting].find((r) => !r.ok);

  return {
    status: "ready",
    settings: settings.ok ? settings.value : null,
    tags: tags.ok ? tags.value : [],
    decisions: decisions.ok ? decisions.value : [],
    waiting: waiting.ok ? waiting.value : [],
    loadError: firstError && !firstError.ok ? firstError.error : null,
    settingsUnreadable: !settings.ok,
  };
}

/** Fails when the tag has gone, for example deleted in another tab. */
function checkTag(repo: Repository, tagId: string): Result<void> {
  const tags = repo.listTags();
  if (!tags.ok) return tags;
  // An empty id is left to validation, which asks the user to choose one.
  return !tagId || tags.value.some((t) => t.id === tagId)
    ? ok(undefined)
    : fail("That tag no longer exists. Choose another.");
}

/** Reads one parked item from storage, since another tab may have settled it. */
function findWaiting(repo: Repository, id: string): Result<WaitingItem> {
  const stored = repo.listWaiting();
  if (!stored.ok) return stored;
  const item = stored.value.find((w) => w.id === id);
  return item
    ? ok(item)
    : fail("That item is no longer waiting. It may have been settled in another tab.");
}

const AppDataContext = createContext<AppData | null>(null);

export function useAppData(): AppData {
  const value = useContext(AppDataContext);
  if (!value) throw new Error("useAppData must be used inside <AppDataProvider>.");
  return value;
}

/**
 * Holds settings, tags and decisions for every page. Storage is read after
 * mount, because localStorage does not exist on the server.
 */
export function AppDataProvider({
  children,
  repository,
}: {
  children: ReactNode;
  repository?: Repository;
}) {
  const [data, setData] = useState<Snapshot>(initial);
  const repoRef = useRef<Repository | null>(null);

  useEffect(() => {
    try {
      repoRef.current = repository ?? createLocalStorageRepository(window.localStorage);
    } catch {
      // Reading window.localStorage throws when storage is blocked by the browser.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- storage only exists after mount
      setData({
        ...initial,
        status: "ready",
        loadError: "Browser storage is blocked, so nothing can be saved.",
      });
      return;
    }
    setData(load(repoRef.current));
  }, [repository]);

  // Another tab can change the saved data; stay in step with it.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      const repo = repoRef.current;
      if (!repo) return;
      const ours = Object.values<string>(STORAGE_KEYS);
      // A null key means the whole store was cleared.
      if (event.key !== null && !ours.includes(event.key)) return;
      setData(load(repo));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Actions read storage when called instead of capturing render-time state,
  // so they keep one identity for the life of the provider.
  const actions = useMemo<AppActions>(() => {
    const currentSettings = (repo: Repository): Settings | null => {
      const result = repo.getSettings();
      return result.ok ? result.value : null;
    };

    const saveSettings = (settings: Settings): Result<Settings> => {
      const repo = repoRef.current;
      if (!repo) return fail(NOT_READY);
      const saved = repo.saveSettings(settings);
      // Re-read storage rather than patching state, so a change made in
      // another tab is never overwritten by a stale copy.
      if (saved.ok) setData(load(repo));
      return saved;
    };

    /** Applies a change to the stored settings and saves the result. */
    const changeSettings = (change: (settings: Settings) => Result<Settings>): Result<Settings> => {
      const repo = repoRef.current;
      if (!repo) return fail(NOT_READY);
      const settings = currentSettings(repo);
      if (!settings) return fail("Set your pay in Settings first.");
      const next = change(settings);
      return next.ok ? saveSettings(next.value) : next;
    };

    return {
      saveSettings,

      savePayDetails: (pay) => changeSettings((s) => withPay(s, s.activeCurrency, pay)),
      removePayDetails: () => changeSettings((s) => withoutPay(s, s.activeCurrency)),
      setRateBasis: (basis) => changeSettings((s) => withBasis(s, s.activeCurrency, basis)),
      saveGoal: (values) =>
        changeSettings((s) => withGoal(s, s.activeCurrency, values, new Date())),
      selectGoal: (id) => changeSettings((s) => withSelectedGoal(s, s.activeCurrency, id)),
      removeGoal: (id) => changeSettings((s) => ok(withoutGoal(s, s.activeCurrency, id))),

      setActiveCurrency(currency) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        return saveSettings(withActiveCurrency(currentSettings(repo), currency));
      },

      addTag(name) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const added = repo.addTag(name);
        if (added.ok) setData(load(repo));
        return added;
      },

      renameTag(id, name) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const renamed = repo.renameTag(id, name);
        if (renamed.ok) setData(load(repo));
        return renamed;
      },

      deleteTag(id, moveTo) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const deleted = repo.deleteTag(id, moveTo);
        // Reload even on failure, since decisions may already have moved.
        setData(load(repo));
        return deleted;
      },

      recordDecision(input) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const tag = checkTag(repo, input.tagId);
        if (!tag.ok) return tag;
        const built = buildDecision(input, currentSettings(repo), new Date(), newId());
        if (!built.ok) return built;
        const saved = repo.saveDecision(built.value);
        if (saved.ok) setData(load(repo));
        return saved;
      },

      updateDecision(id, input) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        // Read storage rather than state, so an edit never rests on a stale copy.
        const stored = repo.listDecisions();
        if (!stored.ok) return stored;
        const existing = stored.value.find((d) => d.id === id);
        if (!existing) {
          return fail("That decision was not found. It may have been deleted in another tab.");
        }
        // An old decision may keep a tag that is already missing.
        const tag = input.tagId === existing.tagId ? ok(undefined) : checkTag(repo, input.tagId);
        if (!tag.ok) return tag;
        const rebuilt = rebuildDecision(existing, input, currentSettings(repo));
        if (!rebuilt.ok) return rebuilt;
        const saved = repo.updateDecision(rebuilt.value);
        if (saved.ok) setData(load(repo));
        return saved;
      },

      answerFollowUp(id, choice) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const stored = repo.listDecisions();
        if (!stored.ok) return stored;
        const existing = stored.value.find((d) => d.id === id);
        if (!existing) {
          return fail("That decision was not found. It may have been deleted in another tab.");
        }
        const answered = applyFollowUp(existing, choice, new Date());
        if (!answered.ok) return answered;
        const saved = repo.updateDecision(answered.value);
        if (saved.ok) setData(load(repo));
        return saved;
      },

      snoozeFollowUp(id) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const stored = repo.listDecisions();
        if (!stored.ok) return stored;
        const existing = stored.value.find((d) => d.id === id);
        if (!existing) {
          return fail("That decision was not found. It may have been deleted in another tab.");
        }
        const snoozed = snoozeFollowUp(existing, new Date(), timeZoneFor(currentSettings(repo)));
        if (!snoozed.ok) return snoozed;
        const saved = repo.updateDecision(snoozed.value);
        if (saved.ok) setData(load(repo));
        return saved;
      },

      parkItem(input, hours) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const tag = checkTag(repo, input.tagId);
        if (!tag.ok) return tag;
        const zone = timeZoneFor(currentSettings(repo));
        const built = buildWaiting(input, new Date(), newId(), zone, hours);
        if (!built.ok) return built;
        const saved = repo.saveWaiting(built.value);
        if (saved.ok) setData(load(repo));
        return saved;
      },

      decideWaiting(id, outcome) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const item = findWaiting(repo, id);
        if (!item.ok) return item;
        const { title, priceMinor, currency, tagId, context, createdAt } = item.value;
        const built = buildDecision(
          { title, priceMinor, currency, tagId, context, outcome },
          currentSettings(repo),
          new Date(),
          newId(),
          // Parking it was the moment the purchase was first considered.
          createdAt,
        );
        if (!built.ok) return built;
        // Removed first, so a failure can never count the same item twice.
        const removed = repo.deleteWaiting(id);
        if (!removed.ok) return removed;
        const saved = repo.saveDecision(built.value);
        if (!saved.ok) {
          const restored = repo.saveWaiting(item.value);
          if (!restored.ok) {
            setData(load(repo));
            return fail(`${saved.error} “${title}” is no longer waiting, so enter it again.`);
          }
        }
        setData(load(repo));
        return saved;
      },

      postponeWaiting(id, hours) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const item = findWaiting(repo, id);
        if (!item.ok) return item;
        const zone = timeZoneFor(currentSettings(repo));
        const saved = repo.saveWaiting(postponeWaiting(item.value, new Date(), zone, hours));
        if (saved.ok) setData(load(repo));
        return saved;
      },

      removeWaiting(id) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const removed = repo.deleteWaiting(id);
        if (removed.ok) setData(load(repo));
        return removed;
      },

      saveBill(bill) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const settings = currentSettings(repo);
        if (!settings) return fail("Set your pay in Settings first.");
        const next = upsertBill(settings, bill);
        return next.ok ? saveSettings(next.value) : next;
      },

      removeBill(id) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const settings = currentSettings(repo);
        if (!settings) return fail("Set your pay in Settings first.");
        return saveSettings(removeBill(settings, id));
      },

      resolveBeforeBills(recalculateThem) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const settings = currentSettings(repo);
        if (!settings) return fail("Set your pay in Settings first.");
        const stored = repo.listDecisions();
        if (!stored.ok) return stored;
        const currency = settings.activeCurrency;
        const changed = recalculateThem
          ? recalculate(stored.value, settings, currency)
          : keepRates(stored.value, currency);
        const saved = repo.updateDecisions(changed);
        if (!saved.ok) return saved;
        setData(load(repo));
        return ok(beforeBills(stored.value, currency).length - changed.length);
      },

      exportBackup() {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const settings = repo.getSettings();
        if (!settings.ok) return settings;
        const tags = repo.listTags();
        if (!tags.ok) return tags;
        const decisions = repo.listDecisions();
        if (!decisions.ok) return decisions;
        const waiting = repo.listWaiting();
        if (!waiting.ok) return waiting;
        return ok(
          createBackup(
            {
              settings: settings.value,
              tags: tags.value,
              decisions: decisions.value,
              waiting: waiting.value,
            },
            new Date(),
          ),
        );
      },

      importBackup(data) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const replaced = repo.replaceAll(data);
        if (replaced.ok) setData(load(repo));
        return replaced;
      },

      exportRaw() {
        const repo = repoRef.current;
        return repo ? repo.readRaw() : fail(NOT_READY);
      },

      discardSettings() {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const discarded = repo.discardSettings();
        if (discarded.ok) setData(load(repo));
        return discarded;
      },

      deleteDecision(id) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const deleted = repo.deleteDecision(id);
        if (deleted.ok) setData(load(repo));
        return deleted;
      },
    };
  }, []);

  const value = useMemo<AppData>(() => ({ ...data, ...actions }), [data, actions]);

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}
