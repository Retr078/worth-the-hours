import { z } from "zod";
import { fail, ok, type Result } from "./result";
import { decisionSchema, settingsSchema, tagSchema, waitingSchema } from "./schemas";

/**
 * Only a guard against loading a huge file. Well above what browser storage can
 * hold, even in a script that takes three bytes a character.
 */
export const MAX_BACKUP_CHARS = 20_000_000;

const NOT_OURS = "That is not a Time-Cost save file, or it is damaged. Nothing was changed.";

const uniqueIds = (items: readonly { id: string }[]) =>
  new Set(items.map((item) => item.id)).size === items.length;

const backupSchema = z.object({
  app: z.literal("time-cost"),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  settings: settingsSchema.nullable(),
  tags: z.array(tagSchema).refine(uniqueIds),
  decisions: z.array(decisionSchema).refine(uniqueIds),
  /** Save files made before "Wait" have none. */
  waiting: z.array(waitingSchema).refine(uniqueIds).default([]),
});

export type Backup = z.infer<typeof backupSchema>;
/** Everything the app stores. */
export type BackupData = Pick<Backup, "settings" | "tags" | "decisions" | "waiting">;

/** The text of a save file. */
export function createBackup(data: BackupData, now: Date): string {
  return JSON.stringify({ app: "time-cost", version: 1, exportedAt: now.toISOString(), ...data });
}

/** Reads a save file, accepting it only if every part of it is valid. */
export function parseBackup(text: string): Result<Backup> {
  if (text.length > MAX_BACKUP_CHARS) return fail(NOT_OURS);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail(NOT_OURS);
  }
  const parsed = backupSchema.safeParse(json);
  return parsed.success ? ok(parsed.data) : fail(NOT_OURS);
}
