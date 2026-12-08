import { dayKey, dayPartsOf, daysBetween } from "./calendar";
import { fail, ok, type Result } from "./result";
import { decisionSchema } from "./schemas";
import type { Decision, Outcome } from "./types";
import { askAgainDay } from "./waiting";

/** How many calendar days pass before a decision is worth looking back on. */
export const FOLLOW_UP_DAYS = 7;

export type FollowUpChoice = NonNullable<Decision["followUp"]>["choice"];

const CHOICES: Record<Outcome, readonly FollowUpChoice[]> = {
  skip: ["still-skipped", "bought-anyway"],
  buy: ["worth-it", "regret"],
};

const LABELS: Record<FollowUpChoice, string> = {
  "still-skipped": "Still glad you skipped it",
  "bought-anyway": "Skipped at first, then bought it",
  "worth-it": "Worth it",
  regret: "Regretted",
};

/** The answers that make sense for a decision, in the order to show them. */
export function choicesFor(outcome: Outcome): readonly FollowUpChoice[] {
  return CHOICES[outcome];
}

/**
 * True once `days` calendar days have passed since the decision, counted in
 * `timeZone`, and the user has not answered yet.
 */
export function isDueForFollowUp(
  decision: Decision,
  now: Date,
  timeZone: string,
  days = FOLLOW_UP_DAYS,
): boolean {
  if (decision.followUp) return false;
  const made = dayPartsOf(new Date(decision.createdAt), timeZone);
  const today = dayPartsOf(now, timeZone);
  if (decision.askAgainOn && dayKey(today) < decision.askAgainOn) return false;
  return daysBetween(made, today) >= days;
}

/** Decisions waiting for a look back, oldest first. Does not change the input. */
export function dueFollowUps(
  decisions: readonly Decision[],
  now: Date,
  timeZone: string,
  days = FOLLOW_UP_DAYS,
): Decision[] {
  return decisions
    .filter((d) => isDueForFollowUp(d, now, timeZone, days))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

/**
 * Records the user's answer. "Bought anyway" turns a skip into a buy, so
 * Analytics counts the money as spent; the price, hours and rate snapshot stay.
 */
export function applyFollowUp(
  decision: Decision,
  choice: FollowUpChoice,
  now: Date,
): Result<Decision> {
  if (decision.followUp) return fail("This decision already has a follow-up.");
  if (!CHOICES[decision.outcome].includes(choice)) {
    return fail("That answer does not fit this decision.");
  }

  const parsed = decisionSchema.safeParse({
    ...decision,
    outcome: choice === "bought-anyway" ? "buy" : decision.outcome,
    followUp: { choice, answeredAt: now.toISOString() },
    askAgainOn: undefined,
  });
  return parsed.success
    ? ok(parsed.data)
    : fail(parsed.error.issues[0]?.message ?? "Invalid follow-up.");
}

/** "Ask me later": keeps the question for another day. */
export function snoozeFollowUp(decision: Decision, now: Date, timeZone: string): Result<Decision> {
  if (decision.followUp) return fail("This decision already has a follow-up.");
  return ok({ ...decision, askAgainOn: askAgainDay(now, timeZone) });
}

/** A short phrase for History, or null when there is no answer yet. */
export function followUpLabel(decision: Decision): string | null {
  return decision.followUp ? LABELS[decision.followUp.choice] : null;
}
