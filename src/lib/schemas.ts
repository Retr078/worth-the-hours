import { z } from "zod";
import { CURRENCIES } from "./currency";

export const currencySchema = z.enum(CURRENCIES);

const positiveInt = z.number().int().positive();

export const outcomeSchema = z.enum(["buy", "skip"]);

/** What the user submits when deciding on an item. */
export const decisionInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  priceMinor: positiveInt,
  currency: currencySchema,
  tagId: z.string().min(1, "Choose a tag"),
  outcome: outcomeSchema,
});

/** A saved decision, with the rate snapshot taken at decision time. */
export const decisionSchema = decisionInputSchema.extend({
  id: z.string().min(1),
  hourlyRateAtDecisionMinor: positiveInt,
  hoursCost: z.number().nonnegative(),
  createdAt: z.iso.datetime(),
});

export const tagSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Tag name is required").max(40),
});

const rateSourceSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("hourly") }),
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

/** One rate per currency, since rates are never converted between currencies. */
export const settingsSchema = z.object({
  activeCurrency: currencySchema,
  rates: z.partialRecord(currencySchema, rateConfigSchema),
});
