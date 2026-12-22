/**
 * Calendar maths in a named time zone. Day counts come from real calendar
 * dates (month lengths and leap years included), never from dividing
 * milliseconds, so a daylight-saving change cannot add or remove a day.
 */

/** A civil date. `month` is 0-based, like `Date`. */
export interface DayParts {
  year: number;
  month: number;
  day: number;
}

const DAY_MS = 86_400_000;

/** The time zone this browser is set to, or UTC when it cannot be read. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Every zone the browser knows, plus UTC, which some engines leave out. */
export function listTimeZones(): string[] {
  const zones =
    typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return [...new Set(["UTC", browserTimeZone(), ...zones])].sort();
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

interface WallClock extends DayParts {
  hour: number;
  minute: number;
  second: number;
}

function wallClock(instant: Date, timeZone: string): WallClock {
  const values: Record<string, number> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return {
    year: values.year,
    month: values.month - 1,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
}

/** The calendar date it is in `timeZone` at this instant. */
export function dayPartsOf(instant: Date, timeZone: string): DayParts {
  const { year, month, day } = wallClock(instant, timeZone);
  return { year, month, day };
}

/** The hour of the day, 0 to 23, it is in `timeZone` at this instant. */
export function hourOf(instant: Date, timeZone: string): number {
  return wallClock(instant, timeZone).hour;
}

/** The weekday in `timeZone` at this instant, counted from Monday = 0 to Sunday = 6. */
export function weekdayOf(instant: Date, timeZone: string): number {
  const { year, month, day } = dayPartsOf(instant, timeZone);
  return (new Date(Date.UTC(year, month, day)).getUTCDay() + 6) % 7;
}

/** How far `timeZone` is ahead of UTC at this instant, in milliseconds. */
function offsetMs(instant: Date, timeZone: string): number {
  const w = wallClock(instant, timeZone);
  const wallAsUtc = Date.UTC(w.year, w.month, w.day, w.hour, w.minute, w.second);
  const wholeSeconds = instant.getTime() - instant.getUTCMilliseconds();
  return wallAsUtc - wholeSeconds;
}

/** The instant a calendar day begins in `timeZone`. */
export function startOfDay(day: DayParts, timeZone: string): Date {
  const wall = Date.UTC(day.year, day.month, day.day);
  const first = wall - offsetMs(new Date(wall), timeZone);
  // The offset can differ at the moment we found, so check once more.
  const second = wall - offsetMs(new Date(first), timeZone);
  return new Date(second);
}

/** Moves a date by whole calendar days (negative goes back). */
export function addDays(day: DayParts, days: number): DayParts {
  const d = new Date(Date.UTC(day.year, day.month, day.day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

/** The first day of the month `months` away from this one. */
export function firstOfMonth(year: number, month: number, months = 0): DayParts {
  const d = new Date(Date.UTC(year, month + months, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: 1 };
}

/** Days in a month of a specific year, so February follows leap years. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: DayParts, to: DayParts): number {
  const a = Date.UTC(from.year, from.month, from.day);
  const b = Date.UTC(to.year, to.month, to.day);
  return Math.round((b - a) / DAY_MS);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD", the value of a date input. */
export function dayKey(day: DayParts): string {
  return `${day.year}-${pad(day.month + 1)}-${pad(day.day)}`;
}

export function monthKey(day: DayParts): string {
  return `${day.year}-${pad(day.month + 1)}`;
}

/** Parses "YYYY-MM-DD"; rejects impossible dates like 2026-02-30 or 2026-13-01. */
export function parseDayKey(text: string): DayParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}
