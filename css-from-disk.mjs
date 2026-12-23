import { readFileSync } from "node:fs";

/**
 * Runs before the Tailwind loader. After an edit, Turbopack can first run the loaders
 * with the old text. Tailwind then notes the file's new timestamp, takes the real text
 * for unchanged, and `next dev` shows every CSS edit one save late. Reading the file
 * here means Tailwind always gets the text that belongs to the timestamp.
 */
export default function cssFromDisk() {
  return readFileSync(this.resourcePath, "utf8");
}
