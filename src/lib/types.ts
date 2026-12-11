import type { z } from "zod";
import type { Currency } from "./currency";
import type {
  billSchema,
  contextSchema,
  decisionSchema,
  goalSchema,
  payDetailsSchema,
  profileSchema,
  rateBasisSchema,
  rateConfigSchema,
  settingsSchema,
  tagSchema,
  waitingSchema,
} from "./schemas";

/** An amount in integer minor units (cents) with its currency. */
export interface Money {
  amountMinor: number;
  currency: Currency;
}

export type Outcome = "buy" | "skip";

export type Bill = z.infer<typeof billSchema>;
export type Context = z.infer<typeof contextSchema>;
export type Goal = z.infer<typeof goalSchema>;
export type PayDetails = z.infer<typeof payDetailsSchema>;
export type RateBasis = z.infer<typeof rateBasisSchema>;
export type Tag = z.infer<typeof tagSchema>;
export type RateConfig = z.infer<typeof rateConfigSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type WaitingItem = z.infer<typeof waitingSchema>;
export type Decision = z.infer<typeof decisionSchema>;
