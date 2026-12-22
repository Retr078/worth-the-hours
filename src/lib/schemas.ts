import { z } from "zod";
import { isValidTimeZone } from "./calendar";
import { CONTEXT_OPTIONS } from "./context";
import { CURRENCIES } from "./currency";

// Zod otherwise probes for eval to compile validators, which the
// Content-Security-Policy blocks. Set before any schema is built.
z.config({ jitless: true });

export const currencySchema = z.enum(CURRENCIES);

const positiveInt = z.number().int().positive();

export const outcomeSchema = z.enum(["buy", "skip"]);

const choiceOf = <T extends string>(options: Record<T, string>) =>
  z.enum(Object.keys(options) as [T, ...T[]]).optional();

export const contextSchema = z.object({
  device: choiceOf(CONTEXT_OPTIONS.device.options),
  place: choiceOf(CONTEXT_OPTIONS.place.options),
  mood: choiceOf(CONTEXT_OPTIONS.mood.options),
  source: choiceOf(CONTEXT_OPTIONS.source.options),
});

/** What the user submits when deciding on an item. */
export const decisionInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  priceMinor: positiveInt,
  currency: currencySchema,
  tagId: z.string().min(1, "Choose a tag"),
  outcome: outcomeSchema,
  context: contextSchema.optional(),
});

/** What the user said when they looked back at a decision. */
export const followUpChoiceSchema = z.enum([
  "still-skipped",
  "bought-anyway",
  "worth-it",
  "regret",
]);

export const followUpSchema = z.object({
  choice: followUpChoiceSchema,
  answeredAt: z.iso.datetime(),
});

/** A saved decision, with the rate snapshot taken at decision time. */
export const decisionSchema = decisionInputSchema.extend({
  id: z.string().min(1),
  hourlyRateAtDecisionMinor: positiveInt,
  hoursCost: z.number().nonnegative(),
  createdAt: z.iso.datetime(),
  /** The goal selected when it was made, which a skip counts toward. */
  goalId: z.string().min(1).optional(),
  /**
   * When the item was really first logged. Unlike `createdAt`, backdating never
   * changes it. Older data has none.
   */
  loggedAt: z.iso.datetime().optional(),
  /** Missing until the user answers the follow-up; older saved data has none. */
  followUp: followUpSchema.optional(),
  /** "YYYY-MM-DD" the follow-up was put off to, if the user chose "Ask me later". */
  askAgainOn: z.iso.date().optional(),
  /**
   * Set once bills are accounted for: bills were entered when it was made (the
   * rate then followed the user's chosen basis), or the user chose what to do. Missing means it predates them, as all older data does.
   */
  rateBasis: z.literal("settled").optional(),
});

/** An item the user has not decided on yet. It counts as neither spent nor saved. */
export const waitingSchema = decisionInputSchema.omit({ outcome: true }).extend({
  id: z.string().min(1),
  createdAt: z.iso.datetime(),
  /** "YYYY-MM-DD" in the user's time zone: the day `askAgainAt` falls on. */
  askAgainOn: z.iso.date(),
  /** The exact moment to ask again. Missing on items saved before timers existed. */
  askAgainAt: z.iso.datetime().optional(),
});

export const tagSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Tag name is required").max(40),
});

const rateSourceSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("hourly"),
    /** Kept for part-time work, so bills are spread over the real hours. */
    hoursPerDay: z.number().gt(0).max(24).optional(),
    weekdaysPerMonth: z.number().gt(0).max(23).optional(),
  }),
  z.object({
    mode: z.literal("monthly"),
    monthlyIncomeMinor: positiveInt,
    hoursPerDay: z.number().gt(0).max(24),
    weekdaysPerMonth: z.number().gt(0).max(23),
  }),
]);

export const rateConfigSchema = z.object({
  hourlyRateMinor: positiveInt,
  source: rateSourceSchema,
});

/** Who the user is and where their days begin and end. */
export const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(60, "Use 60 characters or fewer for your name."),
  timeZone: z.string().refine(isValidTimeZone, "Choose a valid time zone."),
  workType: z.enum(["full", "part"]).optional(),
});

/** A regular cost, taken from pay before purchases are measured. */
export const billSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Enter a name for the bill.").max(60),
  /** Per month, or per year when `period` says so. */
  amountMinor: positiveInt,
  currency: currencySchema,
  /** Missing means monthly, as all older bills are. */
  period: z.literal("annual").optional(),
  /** Listed in the subscription drain. */
  subscription: z.literal(true).optional(),
});

/** Something to save for, filled by purchases skipped from `since` on. */
export const goalSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Enter a name for the goal.").max(60),
  targetMinor: positiveInt,
  /** What is put aside each month. Without it the goal has no date. */
  monthlyMinor: positiveInt.optional(),
  since: z.iso.datetime(),
});

/** The id given to the one goal saved before there could be several. */
export const FIRST_GOAL_ID = "first";

const goalListShape = z
  .object({ selectedId: z.string().min(1), items: z.array(goalSchema).min(1) })
  .refine((list) => new Set(list.items.map((g) => g.id)).size === list.items.length)
  .refine((list) => list.items.some((g) => g.id === list.selectedId));

/** One currency's goals. Older data holds a single goal, which becomes the list. */
const goalListSchema = z.preprocess(
  (value) =>
    value && typeof value === "object" && !("items" in value)
      ? { selectedId: FIRST_GOAL_ID, items: [{ ...value, id: FIRST_GOAL_ID }] }
      : value,
  goalListShape,
);

const weeklyHours = z.number().min(0).max(168);
const weeksOff = z.number().min(0).max(51);

/** What the true net rate is worked out from, for one currency. */
export const payDetailsSchema = z.object({
  /** Whether `grossMinor` is a year's salary or an hourly wage. */
  grossMode: z.enum(["annual", "hourly"]),
  grossMinor: positiveInt,
  paidHoursPerWeek: z.number().gt(0).max(168),
  /** The user's own effective rate; the app has no tax tables. */
  taxPercent: z.number().min(0).lt(100),
  /** Per year. */
  workCostsMinor: z.number().int().min(0),
  commuteHoursPerWeek: weeklyHours,
  prepHoursPerWeek: weeklyHours,
  paidWeeksOff: weeksOff,
  unpaidWeeksOff: weeksOff,
}).refine((p) => p.paidWeeksOff + p.unpaidWeeksOff < 52, "Your weeks off cover the whole year.");

export const rateBasisSchema = z.enum(["standard", "net", "disposable"]);

/** One rate per currency, since rates are never converted between currencies. */
export const settingsSchema = z.object({
  activeCurrency: currencySchema,
  rates: z.partialRecord(currencySchema, rateConfigSchema),
  /** Missing until the user completes first-use setup. */
  profile: profileSchema.optional(),
  bills: z.array(billSchema).optional(),
  goals: z.partialRecord(currencySchema, goalListSchema).optional(),
  pay: z.partialRecord(currencySchema, payDetailsSchema).optional(),
  /** Which rate purchases are measured with. Missing means the default. */
  basis: z.partialRecord(currencySchema, rateBasisSchema).optional(),
});
