import { expect, test } from "@playwright/test";

test("a new user sets a rate, decides on two purchases and finds them in history and analytics", async ({
  page,
}) => {
  // Without a rate the Decide page points the user to Settings.
  await page.goto("/");
  await page.getByRole("link", { name: "Go to Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);

  await page.getByLabel(/hourly rate/i).fill("20");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Settings saved." })).toBeVisible();

  // Skip headphones: the preview shows the hours before anything is saved.
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Decide" }).click();
  await page.getByLabel("What is it?").fill("Headphones");
  await page.getByLabel(/^Price/).fill("100");
  await expect(page.getByText("5h of work")).toBeVisible();
  await page.getByLabel("Tag", { exact: true }).selectOption({ label: "Entertainment" });
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /Skipped .Headphones.\. You saved \$100\.00/ }),
  ).toBeVisible();

  // Buy lunch.
  await page.getByLabel("What is it?").fill("Lunch");
  await page.getByLabel(/^Price/).fill("20");
  await page.getByLabel("Tag", { exact: true }).selectOption({ label: "Eating out" });
  await page.getByRole("button", { name: "Buy" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /Bought .Lunch.\. You spent \$20\.00/ }),
  ).toBeVisible();

  // History lists both, newest first, and survives a reload.
  await nav.getByRole("link", { name: "History" }).click();
  const items = page.getByRole("group", { name: "Decision history" }).getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("Lunch");
  await expect(items.last()).toContainText("Headphones");
  await page.reload();
  await expect(items).toHaveCount(2);

  // Analytics adds it up per outcome.
  await nav.getByRole("link", { name: "Analytics" }).click();
  await expect(page.getByRole("group", { name: "Spent", exact: true })).toContainText("$20.00");
  await expect(page.getByRole("group", { name: "Saved", exact: true })).toContainText("$100.00");
});

test("rejects a price that is not a number and points at the price field", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel(/hourly rate/i).fill("20");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Settings saved." })).toBeVisible();

  await page.goto("/");
  await page.getByLabel("What is it?").fill("Lunch");
  await page.getByLabel(/^Price/).fill("abc");
  await page.getByRole("button", { name: "Buy" }).click();

  await expect(page.getByRole("alert").filter({ hasText: /valid amount/i })).toBeVisible();
  await expect(page.getByLabel(/^Price/)).toHaveAttribute("aria-invalid", "true");
});
