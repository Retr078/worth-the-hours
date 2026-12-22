import { describe, expect, it } from "vitest";
import {
  addDays,
  browserTimeZone,
  dayKey,
  dayPartsOf,
  daysBetween,
  daysInMonth,
  firstOfMonth,
  hourOf,
  isValidTimeZone,
  listTimeZones,
  monthKey,
  weekdayOf,
  parseDayKey,
  startOfDay,
} from "./calendar";

describe("daysInMonth", () => {
  it("knows each month length of an ordinary year", () => {
    const lengths = Array.from({ length: 12 }, (_, m) => daysInMonth(2025, m));
    expect(lengths).toEqual([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
  });

  it("gives February 29 days in leap years only", () => {
    expect(daysInMonth(2024, 1)).toBe(29);
    expect(daysInMonth(2000, 1)).toBe(29);
    expect(daysInMonth(2100, 1)).toBe(28);
    expect(daysInMonth(2026, 1)).toBe(28);
  });

  it("adds up to the length of the year", () => {
    const total = (year: number) =>
      Array.from({ length: 12 }, (_, m) => daysInMonth(year, m)).reduce((a, b) => a + b, 0);
    expect(total(2025)).toBe(365);
    expect(total(2024)).toBe(366);
  });
});

describe("daysBetween", () => {
  it("counts calendar days across month ends", () => {
    expect(daysBetween({ year: 2026, month: 0, day: 31 }, { year: 2026, month: 1, day: 1 })).toBe(1);
    expect(daysBetween({ year: 2026, month: 0, day: 1 }, { year: 2026, month: 2, day: 1 })).toBe(59);
  });

  it("follows leap years", () => {
    expect(daysBetween({ year: 2024, month: 0, day: 1 }, { year: 2025, month: 0, day: 1 })).toBe(366);
    expect(daysBetween({ year: 2025, month: 0, day: 1 }, { year: 2026, month: 0, day: 1 })).toBe(365);
  });

  it("is negative when the second date is earlier", () => {
    expect(daysBetween({ year: 2026, month: 5, day: 10 }, { year: 2026, month: 5, day: 7 })).toBe(-3);
  });
});

describe("addDays and firstOfMonth", () => {
  it("rolls over months and years", () => {
    expect(addDays({ year: 2026, month: 11, day: 31 }, 1)).toEqual({ year: 2027, month: 0, day: 1 });
    expect(addDays({ year: 2026, month: 2, day: 1 }, -1)).toEqual({ year: 2026, month: 1, day: 28 });
    expect(addDays({ year: 2024, month: 2, day: 1 }, -1)).toEqual({ year: 2024, month: 1, day: 29 });
  });

  it("finds the first of a month a few months away", () => {
    expect(firstOfMonth(2026, 10, 3)).toEqual({ year: 2027, month: 1, day: 1 });
    expect(firstOfMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11, day: 1 });
  });
});

describe("dayKey, monthKey and parseDayKey", () => {
  it("formats with zero padding", () => {
    expect(dayKey({ year: 2026, month: 0, day: 5 })).toBe("2026-01-05");
    expect(monthKey({ year: 2026, month: 8, day: 5 })).toBe("2026-09");
  });

  it("round-trips a valid date", () => {
    expect(parseDayKey("2026-06-15")).toEqual({ year: 2026, month: 5, day: 15 });
  });

  it("rejects impossible or malformed dates", () => {
    for (const bad of ["2026-02-30", "2026-13-01", "2026-00-10", "2026-04-31", "26-04-01", "", "abc"]) {
      expect(parseDayKey(bad), bad).toBeNull();
    }
  });

  it("accepts February 29 only in leap years", () => {
    expect(parseDayKey("2024-02-29")).not.toBeNull();
    expect(parseDayKey("2026-02-29")).toBeNull();
  });
});

describe("time zones", () => {
  it("accepts real zones and rejects made-up ones", () => {
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });

  it("lists the browser zone and UTC without duplicates", () => {
    const zones = listTimeZones();
    expect(zones).toContain("UTC");
    expect(zones).toContain(browserTimeZone());
    expect(new Set(zones).size).toBe(zones.length);
  });

  it("reads the calendar date in the given zone", () => {
    const instant = new Date("2026-06-15T23:30:00.000Z");
    expect(dayPartsOf(instant, "UTC")).toEqual({ year: 2026, month: 5, day: 15 });
    expect(dayPartsOf(instant, "Asia/Tokyo")).toEqual({ year: 2026, month: 5, day: 16 });
    expect(dayPartsOf(instant, "America/Los_Angeles")).toEqual({ year: 2026, month: 5, day: 15 });
  });

  it("finds where a day starts, including half-hour zones", () => {
    const day = { year: 2026, month: 5, day: 15 };
    expect(startOfDay(day, "UTC").toISOString()).toBe("2026-06-15T00:00:00.000Z");
    expect(startOfDay(day, "Asia/Kolkata").toISOString()).toBe("2026-06-14T18:30:00.000Z");
    expect(startOfDay(day, "America/New_York").toISOString()).toBe("2026-06-15T04:00:00.000Z");
  });

  it("makes the spring-forward day 23 hours and the fall-back day 25 hours", () => {
    const hours = (day: { year: number; month: number; day: number }) =>
      (startOfDay(addDays(day, 1), "America/New_York").getTime() -
        startOfDay(day, "America/New_York").getTime()) /
      3_600_000;

    expect(hours({ year: 2026, month: 2, day: 8 })).toBe(23);
    expect(hours({ year: 2026, month: 10, day: 1 })).toBe(25);
    expect(hours({ year: 2026, month: 5, day: 15 })).toBe(24);
  });

  it("counts calendar days across a daylight-saving change as whole days", () => {
    // 62 calendar days from Oct 25 pass the Nov 1 fall-back, so they last 62 days + 1 hour.
    const start = { year: 2026, month: 9, day: 25 };
    const end = addDays(start, 62);
    const ms =
      startOfDay(end, "America/New_York").getTime() -
      startOfDay(start, "America/New_York").getTime();

    expect(ms / 86_400_000).not.toBe(62);
    expect(daysBetween(start, end)).toBe(62);
  });
});

describe("hourOf and weekdayOf", () => {
  it("reads the hour in the given zone", () => {
    const at = new Date("2026-06-29T23:30:00.000Z");
    expect(hourOf(at, "UTC")).toBe(23);
    expect(hourOf(at, "Asia/Tokyo")).toBe(8);
    expect(hourOf(new Date("2026-06-29T00:00:00.000Z"), "UTC")).toBe(0);
  });

  it("numbers the weekday from Monday = 0, in the given zone", () => {
    const at = new Date("2026-06-29T23:30:00.000Z"); // a Monday in UTC
    expect(weekdayOf(at, "UTC")).toBe(0);
    expect(weekdayOf(at, "Asia/Tokyo")).toBe(1);
    expect(weekdayOf(new Date("2026-07-05T12:00:00.000Z"), "UTC")).toBe(6);
  });
});
