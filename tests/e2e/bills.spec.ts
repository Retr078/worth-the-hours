import { expect, test } from "@playwright/test";
import { sampleDecisions, seed, SETTINGS, TAGS } from "./support/seed";
import { openAtPrice } from "./support/purchase";

test("bills lower the rate and earlier decisions can be recalculated", async ({ page }) => {
  // Seeded like data saved before bills existed.
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: sampleDecisions() });
  await page.goto("/settings");

  await page.getByLabel("Bill name").fill("Rent");
  // $1,733.33 a month is $10 of the $20 hourly rate.
  await page.getByLabel("Monthly amount (USD)").fill("1733.33");
  await page.getByRole("button", { name: "Add bill" }).click();
  await expect(page.getByText("After bills: $10.00 per hour")).toBeVisible();

  await page.getByRole("button", { name: "Recalculate 3 decisions" }).click();
  await expect(page.getByText("Earlier decisions recalculated.")).toBeVisible();

  await page.goto("/");
  await openAtPrice(page);
  await page.getByLabel("Price (USD)").fill("50");
  await expect(page.getByText("5h of disposable income")).toBeVisible();
  // The usual figure, at $20, sits below.
  await expect(page.getByText("2h 30m of work")).toBeVisible();
  await expect(page.getByText("after bills")).toBeVisible();

  await page.goto("/history");
  // The $100 headphones were 5 hours at $20, and are 10 hours at $10.
  await expect(page.getByRole("listitem").filter({ hasText: "Headphones" })).toContainText("10h");
});
