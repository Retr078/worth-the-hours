import { expect, test } from "@playwright/test";
import { seed, SETTINGS, TAGS, utcDay } from "./support/seed";

test("logs yesterday's purchase, then renames and deletes its tag", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/");
  await page.getByLabel("What is it?").fill("Dinner");
  await page.getByLabel("Price (USD)").fill("40");
  await page.getByLabel("Tag", { exact: true }).selectOption("t-food");
  await page.getByLabel("Date").fill(utcDay(1));
  await page.getByRole("button", { name: "Buy" }).click();

  await page.goto("/history");
  await expect(page.locator("time")).toHaveAttribute("datetime", `${utcDay(1)}T12:00:00.000Z`);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Rename Food" }).click();
  await page.getByLabel("New name for Food").fill("Groceries");
  await page.getByRole("button", { name: "Save name" }).click();
  await page.getByRole("button", { name: "Delete Groceries" }).click();
  await page.getByLabel("Move 1 decision to").selectOption("t-fun");
  await page.getByRole("button", { name: "Delete tag" }).click();
  await expect(page.getByText("Deleted “Groceries”.")).toBeVisible();

  await page.goto("/history");
  await expect(page.getByRole("listitem").filter({ hasText: "Dinner" })).toContainText("Entertainment");
});
