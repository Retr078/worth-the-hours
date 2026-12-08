import { dayPartsOf, daysBetween, parseDayKey, startOfDay } from "./calendar";
import { fail, ok, type Result } from "./result";

const EARLIEST_YEAR = 2000;
const NOON_MS = 12 * 60 * 60 * 1000;

/**
 * The timestamp for a decision made on `date` ("YYYY-MM-DD") in `timeZone`.
 * Today, or no date, means `now`. An earlier day is stored at midday, so a
 * small change of time zone does not move it to a neighbouring date.
 */
export function timestampFor(date: string | undefined, now: Date, timeZone: string): Result<string> {
  if (!date) return ok(now.toISOString());
  const day = parseDayKey(date);
  if (!day || day.year < EARLIEST_YEAR) return fail("Enter a valid date.");
  const ago = daysBetween(day, dayPartsOf(now, timeZone));
  if (ago < 0) return fail("The date cannot be in the future.");
  if (ago === 0) return ok(now.toISOString());
  return ok(new Date(startOfDay(day, timeZone).getTime() + NOON_MS).toISOString());
}
