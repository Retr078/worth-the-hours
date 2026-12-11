import { describe, expect, it } from "vitest";
import { toggleContext } from "./context";
import { contextSchema } from "./schemas";

describe("toggleContext", () => {
  it("picks an option without changing the input", () => {
    const before = { device: "phone" as const };
    expect(toggleContext(before, "mood", "bored")).toEqual({ device: "phone", mood: "bored" });
    expect(before).toEqual({ device: "phone" });
  });

  it("swaps to another option in the same group", () => {
    expect(toggleContext({ mood: "bored" }, "mood", "tired")).toEqual({ mood: "tired" });
  });

  it("clears an option picked a second time, leaving no empty context", () => {
    expect(toggleContext({ mood: "bored", place: "home" }, "mood", "bored")).toEqual({
      place: "home",
    });
    expect(toggleContext({ mood: "bored" }, "mood", "bored")).toBeUndefined();
  });
});

describe("contextSchema", () => {
  it("rejects a value that is not on the list", () => {
    expect(contextSchema.safeParse({ mood: "ecstatic" }).success).toBe(false);
  });
});
