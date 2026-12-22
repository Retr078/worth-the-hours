import { z } from "zod";
import { fail, ok, type Result } from "./result";
import { decisionSchema, settingsSchema, tagSchema, waitingSchema } from "./schemas";

/**
 * Only a guard against loading a huge file. Well above what browser storage can
 * hold, even in a script that takes three bytes a character.
 */
export const MAX_BACKUP_CHARS = 20_000_000;

/** Far more than browser storage can hold; stops a crafted file exhausting memory. */
export const MAX_BACKUP_ITEMS = 50_000;

const NOT_OURS = "That is not a Time-Cost save file, or it is damaged. Nothing was changed.";

const uniqueIds = (items: readonly { id: string }[]) =>
  new Set(items.map((item) => item.id)).size === items.length;

/** A date outside these years would make the all-time charts build endless months. */
const plausible = (item: { createdAt: string }) => {
  const year = new Date(item.createdAt).getUTCFullYear();
  return year >= 2000 && year < 2100;
};

/** The count is checked first, so an oversized list is never validated item by item. */
const list = <T extends z.ZodType<{ id: string }>>(item: T) =>
  z.array(z.unknown()).max(MAX_BACKUP_ITEMS).pipe(z.array(item).refine(uniqueIds));

const backupSchema = z.object({
  app: z.literal("time-cost"),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  settings: settingsSchema.nullable(),
  tags: list(tagSchema),
  decisions: list(decisionSchema.refine(plausible)),
  /** Save files made before "Wait" have none. */
  waiting: list(waitingSchema.refine(plausible)).prefault([]),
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
