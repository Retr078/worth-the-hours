import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { sampleDecisions, seed, SETTINGS, TAGS } from "./support/seed";

const ROUTES = [
  { path: "/", heading: "Is it worth the hours?" },
  { path: "/history", heading: "History" },
  { path: "/analytics", heading: "Analytics" },
  { path: "/settings", heading: "Settings" },
];

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.beforeEach(async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: sampleDecisions() });
});

for (const scheme of ["light", "dark"] as const) {
  for (const { path, heading } of ROUTES) {
    test(`${path} has no WCAG A/AA violations in ${scheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(page.getByText("Loading…")).toHaveCount(0);
      if (path === "/analytics") {
        // Charts draw after data loads; scan once they are in the page.
        await expect(page.getByRole("figure")).toHaveCount(3);
        await expect(page.locator(".recharts-surface").first()).toBeVisible();
      }

      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

      expect(
        results.violations.map((v) => ({
          rule: v.id,
          impact: v.impact,
          targets: v.nodes.map((n) => n.target.join(" ")),
        })),
      ).toEqual([]);
    });
  }
}

test.describe("keyboard", () => {
  test("the first Tab reveals a skip link that moves focus to the main content", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();

    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  });

  test("a purchase can be logged with the keyboard alone", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add a new purchase" }).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Lamp");
    await page.keyboard.press("Enter");
    await expect(page.getByLabel(/^Price/)).toBeFocused();
    await page.keyboard.type("30");
    await page.keyboard.press("Enter");

    const tabTo = async (name: string) => {
      for (let i = 0; i < 25; i += 1) {
        const focused = await page.evaluate(() => document.activeElement?.textContent?.trim());
        if (focused === name) return page.keyboard.press("Enter");
        await page.keyboard.press("Tab");
      }
      throw new Error(`Tab never reached "${name}"`);
    };
    for (const name of ["Entertainment", "Yes, today", "Continue", "Buy"]) await tabTo(name);

    await expect(page.getByRole("status").filter({ hasText: "Bought “Lamp”" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // Closing the pop-up gives focus back to the card that opened it.
    await expect(page.getByRole("button", { name: "Add a new purchase" })).toBeFocused();
  });
});

for (const scheme of ["light", "dark"] as const) {
  test(`no question in the pop-up has WCAG A/AA violations in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.goto("/");
    const press = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const scan = async (question: string) => {
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("heading", { name: question })).toBeVisible();
      // Scan the settled card, not one still fading in.
      await dialog.evaluate((el) =>
        Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null))),
      );
      const results = await new AxeBuilder({ page }).include("dialog").withTags(WCAG_TAGS).analyze();
      expect(results.violations.map((v) => `${question}: ${v.id}`)).toEqual([]);
    };

    await page.getByRole("button", { name: "Add a new purchase" }).click();
    await scan("What is it?");
    await page.getByLabel("What is it?").fill("Lamp");
    await press("Continue");
    await page.getByLabel(/^Price/).fill("30");
    await scan("How much does it cost?");
    await press("Continue");
    // The error state too.
    await press("Continue");
    await scan("What kind of purchase is it?");
    await press("Entertainment");
    await press("No, earlier");
    await scan("Is this from today?");
    await press("Yes, today");
    // One picked chip, so both states are scanned.
    await press("Bored");
    await scan("What was going on?");
    await press("Continue");
    await scan("Is it worth it?");
  });
}
