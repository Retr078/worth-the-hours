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

  // Confirming deletes it, announces that, and keeps the user's place: focus moves
  // to the next row's Delete button rather than back to the top of the page.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Yes, delete" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("status").filter({ hasText: "Deleted" })).toHaveText(
    "Deleted “Lunch”.",
  );
  await expect(page.getByText("Lunch", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete Headphones" })).toBeFocused();
});

test("falls back to the list itself when the last decision is deleted", async ({ page }) => {
  await page.goto("/history");
  for (const title of ["Lunch", "Headphones", "Book", "Old laptop"]) {
    await page.getByRole("button", { name: `Delete ${title}` }).click();
    await page.getByRole("button", { name: "Yes, delete" }).click();
  }

  await expect(page.getByText(/no decisions yet/i)).toBeVisible();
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

test("a second tab stays in step when a decision is deleted in the first", async ({ context, page }) => {
  await page.goto("/history");
  const other = await context.newPage();
  await other.goto("/history");
  await expect(other.getByText("Lunch", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Delete Lunch" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByText("Lunch", { exact: true })).toHaveCount(0);

  // No reload: the other tab hears about the change through the storage event.
  await expect(other.getByText("Lunch", { exact: true })).toHaveCount(0);
  await expect(other.getByText("Headphones", { exact: true })).toBeVisible();
});

test("a second tab keeps changes made in the first when it records a decision", async ({
  context,
  page,
}) => {
  await page.goto("/");
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByLabel("What is it?")).toBeVisible();

  await page.getByLabel("What is it?").fill("From tab one");
  await page.getByLabel(/^Price/).fill("10");
  await page.getByLabel("Tag", { exact: true }).selectOption({ label: "Food" });
  await page.getByRole("button", { name: "Buy" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Bought/ })).toBeVisible();

  await other.getByLabel("What is it?").fill("From tab two");
  await other.getByLabel(/^Price/).fill("20");
  await other.getByLabel("Tag", { exact: true }).selectOption({ label: "Food" });
  await other.getByRole("button", { name: "Buy" }).click();
  await expect(other.getByRole("status").filter({ hasText: /Bought/ })).toBeVisible();

  await other.goto("/history");
  await expect(other.getByText("From tab one", { exact: true })).toBeVisible();
  await expect(other.getByText("From tab two", { exact: true })).toBeVisible();
});
