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
import { applyFollowUp, type FollowUpChoice } from "@/lib/followup";
import {
  createLocalStorageRepository,
  STORAGE_KEYS,
  type Repository,
} from "@/lib/repository";
import { createBackup, type BackupData } from "@/lib/backup";
import type { Currency } from "@/lib/currency";
import { newId } from "@/lib/id";
import { fail, ok, type Result } from "@/lib/result";
import { withActiveCurrency } from "@/lib/settings";
import type { Decision, Settings, Tag } from "@/lib/types";

interface Snapshot {
  status: "loading" | "ready";
  settings: Settings | null;
  tags: Tag[];
  decisions: Decision[];
  loadError: string | null;
}

export interface AppActions {
  saveSettings(settings: Settings): Result<Settings>;
  /** Remembers the currency used for logging purchases. */
  setActiveCurrency(currency: Currency): Result<Settings>;
  addTag(name: string): Result<Tag>;
  recordDecision(input: DecisionInput): Result<Decision>;
  /** Edits a saved decision. Its id, date and (same-currency) rate snapshot are kept. */
  updateDecision(id: string, input: DecisionInput): Result<Decision>;
  /** Records how a past decision turned out. "Bought anyway" turns a skip into a buy. */
  answerFollowUp(id: string, choice: FollowUpChoice): Result<Decision>;
  deleteDecision(id: string): Result<void>;
  /** The text of a save file holding everything stored. */
  exportBackup(): Result<string>;
  /** Replaces everything stored with the contents of a save file. */
  importBackup(data: BackupData): Result<void>;
}

export interface AppData extends Snapshot, AppActions {}

const NOT_READY = "Storage is not ready yet. Please try again in a moment.";

const initial: Snapshot = {
  status: "loading",
  settings: null,
  tags: [],
  decisions: [],
  loadError: null,
};

function load(repo: Repository): Snapshot {
  const settings = repo.getSettings();
  const tags = repo.listTags();
  const decisions = repo.listDecisions();
  const firstError = [settings, tags, decisions].find((r) => !r.ok);

  return {
    status: "ready",
    settings: settings.ok ? settings.value : null,
    tags: tags.ok ? tags.value : [],
    decisions: decisions.ok ? decisions.value : [],
    loadError: firstError && !firstError.ok ? firstError.error : null,
  };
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

    return {
      saveSettings,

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

      recordDecision(input) {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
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

      exportBackup() {
        const repo = repoRef.current;
        if (!repo) return fail(NOT_READY);
        const settings = repo.getSettings();
        if (!settings.ok) return settings;
        const tags = repo.listTags();
        if (!tags.ok) return tags;
        const decisions = repo.listDecisions();
        if (!decisions.ok) return decisions;
        return ok(
          createBackup(
            { settings: settings.value, tags: tags.value, decisions: decisions.value },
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
