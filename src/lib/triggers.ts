import { dayKey, dayPartsOf, hourOf, weekdayOf } from "./calendar";
import { CONTEXT_OPTIONS, type ContextKey } from "./context";
import type { Decision } from "./types";

/** Entries with a real logging time needed before any insight is shown. */
export const MIN_ENTRIES = 15;
/** Entries a context needs before its rates are shown, so one purchase is not a "pattern". */
export const MIN_GROUP = 5;
const MAX_TRIGGERS = 5;

/** Parts of the day. Together they cover hours 0 to 23 exactly once. */
export const TIME_BLOCKS = [
  { id: "night", label: "Night", hours: "12am–6am", from: 0, to: 6 },
  { id: "morning", label: "Morning", hours: "6am–11am", from: 6, to: 11 },
  { id: "midday", label: "Midday", hours: "11am–2pm", from: 11, to: 14 },
  { id: "afternoon", label: "Afternoon", hours: "2pm–6pm", from: 14, to: 18 },
  { id: "evening", label: "Evening", hours: "6pm–10pm", from: 18, to: 22 },
  { id: "late", label: "Late night", hours: "10pm–12am", from: 22, to: 24 },
] as const;

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** The index into `TIME_BLOCKS` of an hour, 0 to 23. */
export function timeBlockOf(hour: number): number {
  return TIME_BLOCKS.findIndex((block) => hour >= block.from && hour < block.to);
}

type LoggedDecision = Decision & { loggedAt: string };

/** Entries with a real logging time. Older data has none and is left out. */
function logged(decisions: readonly Decision[]): LoggedDecision[] {
  return decisions.filter((d): d is LoggedDecision => Boolean(d.loggedAt));
}

/**
 * Entries whose logging time says when the item was considered. A backdated
 * one only says when it was typed in. A parked item decided later still counts.
 */
function timed(decisions: readonly Decision[], timeZone: string): LoggedDecision[] {
  const day = (iso: string) => dayKey(dayPartsOf(new Date(iso), timeZone));
  return logged(decisions).filter((d) => day(d.createdAt) >= day(d.loggedAt));
}

export interface UnlockStatus {
  unlocked: boolean;
  count: number;
  /** How many more entries are needed. */
  needed: number;
}

export function unlockStatus(decisions: readonly Decision[], timeZone: string): UnlockStatus {
  const count = timed(decisions, timeZone).length;
  return { unlocked: count >= MIN_ENTRIES, count, needed: Math.max(0, MIN_ENTRIES - count) };
}

export interface HeatCell {
  total: number;
  bought: number;
}

export interface Heatmap {
  /** `cells[block][weekday]`, blocks in `TIME_BLOCKS` order and weekdays Monday first. */
  cells: HeatCell[][];
  total: number;
  maxTotal: number;
}

/** When items were first considered, by time block and weekday in `timeZone`. */
export function heatmap(decisions: readonly Decision[], timeZone: string): Heatmap {
  const cells = TIME_BLOCKS.map(() => WEEKDAYS.map((): HeatCell => ({ total: 0, bought: 0 })));
  const entries = timed(decisions, timeZone);
  for (const entry of entries) {
    const at = new Date(entry.loggedAt);
    const cell = cells[timeBlockOf(hourOf(at, timeZone))][weekdayOf(at, timeZone)];
    cell.total += 1;
    if (entry.outcome === "buy") cell.bought += 1;
  }
  return {
    cells,
    total: entries.length,
    maxTotal: Math.max(0, ...cells.flat().map((cell) => cell.total)),
  };
}

export interface ContextRate {
  key: ContextKey;
  value: string;
  label: string;
  group: string;
  bought: number;
  skipped: number;
  total: number;
  skipRate: number;
  buyRate: number;
}

const KEYS = Object.keys(CONTEXT_OPTIONS) as ContextKey[];

/** Buys and skips for each context value that has enough entries, biggest group first. */
export function contextRates(decisions: readonly Decision[]): ContextRate[] {
  const groups = new Map<string, { key: ContextKey; value: string; bought: number; skipped: number }>();
  for (const entry of logged(decisions)) {
    for (const key of KEYS) {
      const value = entry.context?.[key];
      if (!value) continue;
      const id = `${key}:${value}`;
      const group = groups.get(id) ?? { key, value, bought: 0, skipped: 0 };
      if (entry.outcome === "buy") group.bought += 1;
      else group.skipped += 1;
      groups.set(id, group);
    }
  }
  return [...groups.values()]
    .map((g) => {
      const total = g.bought + g.skipped;
      const options: Record<string, string> = CONTEXT_OPTIONS[g.key].options;
      return {
        ...g,
        label: options[g.value] ?? g.value,
        group: CONTEXT_OPTIONS[g.key].label,
        total,
        skipRate: g.skipped / total,
        buyRate: g.bought / total,
      };
    })
    .filter((row) => row.total >= MIN_GROUP)
    .sort((a, b) => b.total - a.total);
}

export interface Trigger {
  key: ContextKey;
  value: string;
  label: string;
  group: string;
  bought: number;
  total: number;
}

/** The contexts that came with the most purchases, among those with enough entries. */
export function topTriggers(decisions: readonly Decision[]): Trigger[] {
  return contextRates(decisions)
    .filter((row) => row.bought > 0)
    .map(({ key, value, label, group, bought, total }) => ({ key, value, label, group, bought, total }))
    .sort((a, b) => b.bought - a.bought || b.total - a.total)
    .slice(0, MAX_TRIGGERS);
}
