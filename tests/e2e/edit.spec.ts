import { expect, test, type Page } from "@playwright/test";
import { sampleDecisions, seed, SETTINGS, TAGS } from "./support/seed";

test.beforeEach(async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: sampleDecisions() });
});

const row = (page: Page, title: string) =>
  page.getByRole("listitem").filter({ hasText: title });

test("edits a price with the keyboard, recomputes hours, and keeps it after a reload", async ({
  page,
}) => {
  await page.goto("/history");
  const edit = page.getByRole("button", { name: "Edit Lunch" });

  await edit.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("form", { name: "Edit Lunch" })).toBeVisible();
  await expect(page.getByLabel("What is it?")).toBeFocused();

  // $20/h: $40.00 of lunch is 2 hours of work.
  await page.getByLabel(/^Price/).fill("40");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toHaveText(
    "Saved changes to “Lunch”.",
  );
  await expect(page.getByRole("form", { name: "Edit Lunch" })).toHaveCount(0);
  await expect(edit).toBeFocused();
  await expect(row(page, "Lunch")).toContainText("$40.00");
  await expect(row(page, "Lunch")).toContainText("2h");

  await page.reload();
  await expect(row(page, "Lunch")).toContainText("$40.00");
  await expect(row(page, "Lunch")).toContainText("2h");
});

test("changing the outcome moves the decision between spent and saved", async ({ page }) => {
  await page.goto("/history");
  await expect(row(page, "Headphones")).toContainText("Skipped");

  await page.getByRole("button", { name: "Edit Headphones" }).click();
  await page.getByRole("radio", { name: "Bought" }).check();
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(row(page, "Headphones")).toContainText("Bought");
  await page.reload();
  await expect(row(page, "Headphones")).toContainText("Bought");
});

test("switching currency uses that currency's rate", async ({ page }) => {
  await page.goto("/history");
  await page.getByRole("button", { name: "Edit Lunch" }).click();

  // €15/h: €30.00 is 2 hours of work.
  await page.getByLabel("Currency", { exact: true }).selectOption("EUR");
  await page.getByLabel(/^Price/).fill("30");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(row(page, "Lunch")).toContainText("€30.00");
  await expect(row(page, "Lunch")).toContainText("2h");
});

test("a bad price keeps the form open, marks the field and links the error", async ({ page }) => {
  await page.goto("/history");
  await page.getByRole("button", { name: "Edit Lunch" }).click();

  await page.getByLabel(/^Price/).fill("abc");
  await page.getByRole("button", { name: "Save changes" }).click();

  const price = page.getByLabel(/^Price/);
  await expect(price).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("form", { name: "Edit Lunch" })).toBeVisible();
  const errorId = await price.getAttribute("aria-describedby");
  await expect(page.locator(`[id="${errorId}"]`)).toContainText(/valid amount/i);
  await expect(row(page, "Lunch")).toContainText("$20.00");
});

test("Escape discards the edit and returns focus to Edit", async ({ page }) => {
  await page.goto("/history");
  await page.getByRole("button", { name: "Edit Lunch" }).click();
  await page.getByLabel("What is it?").fill("Something else");

  await page.keyboard.press("Escape");

  await expect(page.getByRole("form", { name: "Edit Lunch" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit Lunch" })).toBeFocused();
  await expect(row(page, "Lunch")).toBeVisible();
  await expect(page.getByText("Something else")).toHaveCount(0);
});
