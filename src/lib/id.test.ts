import { afterEach, describe, expect, it, vi } from "vitest";
import { newId } from "./id";

afterEach(() => vi.unstubAllGlobals());

describe("newId", () => {
  it("returns unique, non-empty ids", () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId()));
    expect(ids.size).toBe(200);
    expect([...ids].every((id) => id.length > 0)).toBe(true);
  });

  it("uses crypto.randomUUID when it is available", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "fixed-uuid" });
    expect(newId()).toBe("fixed-uuid");
  });

  it("falls back to getRandomValues when randomUUID is missing (insecure context)", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array) => bytes.fill(255),
    });
    expect(newId()).toBe("ff".repeat(16));
  });

  it("still returns an id when crypto is not available at all", () => {
    vi.stubGlobal("crypto", undefined);
    const first = newId();
    const second = newId();
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(second).not.toBe(first);
  });
});
