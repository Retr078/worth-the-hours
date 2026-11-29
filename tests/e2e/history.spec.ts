import { expect, test } from "@playwright/test";
import { sampleDecisions, seed, SETTINGS, TAGS } from "./support/seed";

test.beforeEach(async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: sampleDecisions() });
});

test("deletes a decision with the keyboard only, after confirming", async ({ page }) => {
  await page.goto("/history");
  const del = page.getByRole("button", { name: "Delete Lunch" });
  await expect(del).toBeVisible();

  // Opening the question puts focus on the safe choice.
  await del.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expect(del).toHaveAttribute("aria-expanded", "true");

  // Escape backs out and returns focus to where the user was.
  await page.keyboard.press("Escape");
  await expect(del).toBeFocused();
  await expect(del).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("Lunch", { exact: true })).toBeVisible();

  // Confirming deletes it, announces that, and keeps focus inside the list.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Yes, delete" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("status").filter({ hasText: "Deleted" })).toHaveText(
    "Deleted “Lunch”.",
  );
  await expect(page.getByText("Lunch", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Decision history" })).toBeFocused();
});

test("a deleted decision stays deleted after a reload", async ({ page }) => {
  await page.goto("/history");
  await page.getByRole("button", { name: "Delete Lunch" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByText("Lunch", { exact: true })).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("Headphones", { exact: true })).toBeVisible();
  await expect(page.getByText("Lunch", { exact: true })).toHaveCount(0);
});

test("clicking Cancel keeps the decision", async ({ page }) => {
  await page.goto("/history");
  await page.getByRole("button", { name: "Delete Headphones" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();

  await expect(page.getByText("Headphones", { exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: /confirm deleting/i })).toHaveCount(0);
});
