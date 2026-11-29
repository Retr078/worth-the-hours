/**
 * A unique id. `crypto.randomUUID` only exists in secure contexts (HTTPS or
 * localhost), so this falls back instead of throwing, for example when the
 * app is opened from a phone over a plain-HTTP local network address.
 */
export function newId(): string {
  const c: Crypto | undefined = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();

  const bytes = new Uint8Array(16);
  if (typeof c?.getRandomValues === "function") {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
