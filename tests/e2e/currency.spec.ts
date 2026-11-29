import { expect, test } from "@playwright/test";
import { sampleDecisions, seed, SETTINGS, TAGS } from "./support/seed";

test.beforeEach(async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: sampleDecisions() });
});

test("remembers the currency chosen when logging a purchase", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("USD");

  await page.getByLabel("Currency", { exact: true }).selectOption("EUR");
  await expect(page.getByLabel("Price (EUR)")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("EUR");
  await expect(page.getByLabel("Price (EUR)")).toBeVisible();
});

test("analytics opens in the remembered currency and never mixes currencies", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Currency", { exact: true }).selectOption("EUR");

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Analytics" }).click();
  // The Decide page can stay mounted but hidden, so look inside the filters.
  const currency = page.getByRole("region", { name: "Filters" }).getByLabel("Currency");
  await expect(currency).toHaveValue("EUR");
  const spent = page.getByRole("group", { name: "Spent", exact: true });
  await expect(spent).toContainText("€15.00");

  await currency.selectOption("USD");
  await expect(spent).toContainText("$20.00");
  await expect(spent).not.toContainText("€");
});

test("logs a purchase in the chosen currency", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Currency", { exact: true }).selectOption("EUR");
  await page.getByLabel("What is it?").fill("Notebook");
  await page.getByLabel(/^Price/).fill("30");
  await expect(page.getByText("2h of work")).toBeVisible();
  await page.getByLabel("Tag", { exact: true }).selectOption({ label: "Bills" });
  await page.getByRole("button", { name: "Buy" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: /Bought .Notebook.\. You spent €30\.00/ }),
  ).toBeVisible();
});
