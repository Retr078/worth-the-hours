import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seed, SETTINGS, TAGS } from "./support/seed";
import { fillPurchase } from "./support/purchase";

test("a goal fills as purchases are skipped, and stays after a reload", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/settings");
  await page.getByLabel("Goal name").fill("Trip");
  await page.getByLabel("Target amount (USD)").fill("100");
  await page.getByRole("button", { name: "Set goal" }).click();

  await page.goto("/");
  await fillPurchase(page, { title: "Shoes", price: "40", tag: "Entertainment" });
  await page.getByRole("button", { name: "Skip", exact: true }).click();

  const goal = page.getByRole("region", { name: "Goal: Trip" });
  await expect(goal).toContainText("$40.00 of $100.00 skipped");
  await page.reload();
  await expect(goal).toContainText("$60.00 to go");
});

test("shows how far a purchase pushes the goal back", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/settings");
  await page.getByLabel("Goal name").fill("Trip");
  await page.getByLabel("Target amount (USD)").fill("1000");
  await page.getByLabel("Saved each month (USD)").fill("100");
  await page.getByRole("button", { name: "Set goal" }).click();
  await expect(page.getByRole("radio", { name: /Trip/ })).toBeChecked();

  await page.goto("/");
  await fillPurchase(page, { title: "Shoes", price: "50", tag: "Entertainment" });
  await page.getByText("See the full picture").click();
  await expect(page.getByText("if you buy this (2 weeks later)")).toBeVisible();
});

// Loaded directly: Firefox crashes if this scan follows the page visits above.
for (const colorScheme of ["light", "dark"] as const) {
  for (const path of ["/", "/settings"]) {
    test(`${path} with a goal has no WCAG A/AA violations in ${colorScheme} mode`, async ({ page }) => {
      const goals = { USD: { name: "Trip", targetMinor: 10000, since: "2026-01-01T00:00:00.000Z" } };
      await seed(page, { settings: { ...SETTINGS, goals } as typeof SETTINGS, tags: TAGS });
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.getByRole("heading", { name: /goal/i })).toBeVisible();

      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}
