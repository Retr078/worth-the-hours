import { addDays, dayKey, dayPartsOf } from "./calendar";
import { fail, ok, type Result } from "./result";
import { waitingSchema } from "./schemas";
import type { WaitingItem } from "./types";

/** How many calendar days "Wait" and "Ask me later" put a question off for. */
export const WAIT_DAYS = 3;

export type WaitingInput = Pick<WaitingItem, "title" | "priceMinor" | "currency" | "tagId" | "context">;

/** The day to ask again, counted in the user's time zone. */
export function askAgainDay(now: Date, timeZone: string): string {
  return dayKey(addDays(dayPartsOf(now, timeZone), WAIT_DAYS));
}

export function buildWaiting(
  input: WaitingInput,
  now: Date,
  id: string,
  timeZone: string,
): Result<WaitingItem> {
  const parsed = waitingSchema.safeParse({
    ...input,
    id,
    createdAt: now.toISOString(),
    askAgainOn: askAgainDay(now, timeZone),
  });
  return parsed.success
    ? ok(parsed.data)
    : fail(parsed.error.issues[0]?.message ?? "Invalid item.");
}

/** Items to ask about today, longest waiting first. Does not change the input. */
export function dueWaiting(
  items: readonly WaitingItem[],
  now: Date,
  timeZone: string,
): WaitingItem[] {
  const today = dayKey(dayPartsOf(now, timeZone));
  return items
    .filter((item) => item.askAgainOn <= today)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function postponeWaiting(item: WaitingItem, now: Date, timeZone: string): WaitingItem {
  return { ...item, askAgainOn: askAgainDay(now, timeZone) };
}
