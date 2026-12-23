import { expect, test, type Page } from "@playwright/test";
import { decision, seed, SETTINGS, TAGS } from "./support/seed";

const row = (page: Page, title: string) =>
  page.getByRole("listitem").filter({ hasText: title });

test.describe("with decisions that are due", () => {
  test.beforeEach(async ({ page }) => {
    await seed(page, {
      settings: SETTINGS,
      tags: TAGS,
      decisions: [
        decision({ id: "f1", title: "Headphones", priceMinor: 10000, tagId: "t-fun", outcome: "skip", daysAgo: 10 }),
        decision({ id: "f2", title: "Lunch", priceMinor: 2000, tagId: "t-food", outcome: "buy", daysAgo: 20 }),
      ],
    });
  });

  test("asks about the oldest first, and each answer is saved and announced", async ({ page }) => {
    await page.goto("/");
    const card = page.getByRole("region", { name: "Looking back" });

    await expect(card).toContainText("Lunch");
    await expect(card).toContainText("1 of 2 waiting");

    await card.getByRole("button", { name: "It was worth it" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved your answer" })).toHaveText(
      "Saved your answer for “Lunch”: Worth it.",
    );

    // The next one is now first in line.
    await expect(card).toContainText("Headphones");
    await expect(card).toContainText("1 of 1 waiting");
    await card.getByRole("button", { name: "I bought it anyway" }).click();

    await expect(page.getByRole("heading", { name: "Looking back" })).toHaveCount(0);
  });

  test("answers can be given with the keyboard alone", async ({ page }) => {
    await page.goto("/");
    const worth = page.getByRole("button", { name: "It was worth it" });
    await worth.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Still glad I skipped it" })).toBeVisible();
  });

  test("bought anyway shows in History as a purchase, and stays answered after a reload", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "It was worth it" }).click();
    await page.getByRole("button", { name: "I bought it anyway" }).click();

    await page.reload();
    await expect(page.getByRole("heading", { name: "Looking back" })).toHaveCount(0);

    await page.goto("/history");
    await expect(row(page, "Headphones")).toContainText("Bought");
    await expect(row(page, "Headphones")).toContainText("Skipped at first, then bought it");
    await expect(row(page, "Lunch")).toContainText("Worth it");
  });
});

test("does not ask about a recent decision", async ({ page }) => {
  await seed(page, {
    settings: SETTINGS,
    tags: TAGS,
    decisions: [decision({ id: "n1", title: "Coffee", priceMinor: 500, tagId: "t-food", outcome: "skip", daysAgo: 2 })],
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Add a new purchase" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Looking back" })).toHaveCount(0);
});
