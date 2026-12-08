import { expect, test } from "@playwright/test";
import { sampleDecisions, seed, SETTINGS, TAGS, utcDay } from "./support/seed";

test.beforeEach(async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: sampleDecisions() });
  await page.goto("/history");
});

test("searches and filters History, then clears", async ({ page }) => {
  const rows = page.getByRole("listitem").filter({ has: page.getByRole("time") });
  await expect(rows).toHaveCount(4);

  await page.getByRole("searchbox", { name: "Search by title" }).fill("lap");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Old laptop");
  await page.getByRole("button", { name: "Clear filters" }).click();

  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("Filter by tag").selectOption({ label: "Entertainment" });
  await page.getByLabel("Filter by currency").selectOption("USD");
  await page.getByLabel("From").fill(utcDay(30));
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Headphones");
  await expect(page.getByText("Showing 1 of 4 decisions.")).toBeVisible();

  await page.getByLabel("Filter by outcome").selectOption("buy");
  await expect(page.getByText("No decisions match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(rows).toHaveCount(4);
});
