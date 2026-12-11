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
        await expect(page.getByRole("figure")).toHaveCount(2);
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

  test("every control on the Decide page can be reached with Tab", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByLabel("What is it?")).toBeVisible();

    const reached = new Set<string>();
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press("Tab");
      const name = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return el?.getAttribute("aria-label") || el?.id || el?.textContent?.trim() || "";
      });
      reached.add(name);
    }

    for (const expected of ["currency", "title", "price", "tag", "new-tag", "Add tag", "Buy", "Skip"]) {
      expect(reached, `Tab never reached "${expected}"`).toContain(expected);
    }
  });
});

for (const scheme of ["light", "dark"] as const) {
  test(`the open context chips have no WCAG A/AA violations in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await page.getByText("Add context (optional)").click();
    // One picked chip, so both states are scanned.
    await page.getByRole("button", { name: "Bored" }).click();

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
}
