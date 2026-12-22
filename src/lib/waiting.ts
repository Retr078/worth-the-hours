import { addDays, dayKey, dayPartsOf, parseDayKey } from "./calendar";
import { fail, ok, type Result } from "./result";
import { waitingSchema } from "./schemas";
import type { WaitingItem } from "./types";

/** How many calendar days a follow-up's "Ask me later" puts a question off for. */
export const WAIT_DAYS = 3;

export type WaitingInput = Pick<WaitingItem, "title" | "priceMinor" | "currency" | "tagId" | "context">;

/** The cooling-off timers on offer, as exact numbers of hours. */
export const WAIT_CHOICES = [
  { hours: 24, label: "24 hours" },
  { hours: 72, label: "72 hours" },
  { hours: 168, label: "7 days" },
] as const;

export type WaitHours = (typeof WAIT_CHOICES)[number]["hours"];

export const DEFAULT_WAIT_HOURS: WaitHours = 24;

const HOUR_MS = 3_600_000;

export const waitLabel = (hours: WaitHours): string =>
  WAIT_CHOICES.find((choice) => choice.hours === hours)?.label ?? `${hours} hours`;

const isWaitHours = (hours: number): hours is WaitHours =>
  WAIT_CHOICES.some((choice) => choice.hours === hours);

/** Reads a form value as one of the timers on offer, or nothing. */
export function parseWaitHours(value: string): WaitHours | undefined {
  const hours = Number(value);
  return isWaitHours(hours) ? hours : undefined;
}

/** The day to ask again, counted in the user's time zone. */
export function askAgainDay(now: Date, timeZone: string): string {
  return dayKey(addDays(dayPartsOf(now, timeZone), WAIT_DAYS));
}

/** The timer fields for waiting `hours` from `now`. */
function timer(now: Date, hours: WaitHours, timeZone: string): Pick<WaitingItem, "askAgainAt" | "askAgainOn"> {
  const at = new Date(now.getTime() + hours * HOUR_MS);
  return { askAgainAt: at.toISOString(), askAgainOn: dayKey(dayPartsOf(at, timeZone)) };
}

export function buildWaiting(
  input: WaitingInput,
  now: Date,
  id: string,
  timeZone: string,
  hours: WaitHours = DEFAULT_WAIT_HOURS,
): Result<WaitingItem> {
  // The type already limits this, but a caller outside TypeScript could pass anything.
  if (!isWaitHours(hours)) return fail("Choose how long to wait.");
  const parsed = waitingSchema.safeParse({
    ...input,
    id,
    createdAt: now.toISOString(),
    ...timer(now, hours, timeZone),
  });
  return parsed.success
    ? ok(parsed.data)
    : fail(parsed.error.issues[0]?.message ?? "Invalid item.");
}

function isDue(item: WaitingItem, now: Date, today: string): boolean {
  return item.askAgainAt ? new Date(item.askAgainAt).getTime() <= now.getTime() : item.askAgainOn <= today;
}

/** Items to ask about now, longest waiting first. Does not change the input. */
export function dueWaiting(
  items: readonly WaitingItem[],
  now: Date,
  timeZone: string,
): WaitingItem[] {
  const today = dayKey(dayPartsOf(now, timeZone));
  return items
    .filter((item) => isDue(item, now, today))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Puts the item off for `hours` more, counted from now. Returns a new item. */
export function postponeWaiting(
  item: WaitingItem,
  now: Date,
  timeZone: string,
  hours: WaitHours = DEFAULT_WAIT_HOURS,
): WaitingItem {
  return { ...item, ...timer(now, hours, timeZone) };
}

/** How long until the item is asked about, e.g. "in 2d 3h", or "due now". */
export function timeLeftLabel(item: WaitingItem, now: Date, timeZone: string): string {
  const today = dayKey(dayPartsOf(now, timeZone));
  if (isDue(item, now, today)) return "due now";
  if (!item.askAgainAt) {
    const day = parseDayKey(item.askAgainOn);
    if (!day) return `on ${item.askAgainOn}`;
    const label = new Date(Date.UTC(day.year, day.month, day.day)).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
    return `on ${label}`;
  }
  const ms = new Date(item.askAgainAt).getTime() - now.getTime();
  if (ms < 60_000) return "in under a minute";
  const minutes = Math.ceil(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  // Two units at most; minutes only matter when under a day away.
  const parts: [number, string][] = days > 0 ? [[days, "d"], [hours, "h"]] : [[hours, "h"], [mins, "m"]];
  return `in ${parts.filter(([n]) => n > 0).map(([n, u]) => `${n}${u}`).join(" ")}`;
}
