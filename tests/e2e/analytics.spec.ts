import { expect, test, type Page } from "@playwright/test";
import { sampleDecisions, seed, SETTINGS, TAGS, utcDay } from "./support/seed";

const spent = (page: Page) => page.getByRole("group", { name: "Spent", exact: true });
const saved = (page: Page) => page.getByRole("group", { name: "Saved", exact: true });

test.beforeEach(async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: sampleDecisions() });
  await page.goto("/analytics");
  await expect(spent(page)).toBeVisible();
});

test("defaults to the last 30 days in the active currency", async ({ page }) => {
  await expect(page.getByLabel("Period", { exact: true })).toHaveValue("last30");
  await expect(spent(page)).toContainText("$20.00");
  await expect(saved(page)).toContainText("$100.00");
  // The 100-day-old purchase is outside the period.
  await expect(spent(page)).not.toContainText("1,020");
});

test("all time includes older decisions", async ({ page }) => {
  await page.getByLabel("Period", { exact: true }).selectOption("all");
  await expect(spent(page)).toContainText("$1,020.00");
});

test("a custom range only counts decisions inside it", async ({ page }) => {
  await page.getByLabel("Period", { exact: true }).selectOption("custom");
  await expect(page.getByText(/choose a start and an end date/i)).toBeVisible();

  await page.getByLabel("From", { exact: true }).fill(utcDay(5));
  await page.getByLabel("To", { exact: true }).fill(utcDay(0));

  await expect(spent(page)).toContainText("$20.00");
  await expect(saved(page)).toContainText("$100.00");
});

test("a backwards custom range shows an error linked to both dates", async ({ page }) => {
  await page.getByLabel("Period", { exact: true }).selectOption("custom");
  await page.getByLabel("From", { exact: true }).fill("2026-04-30");
  await page.getByLabel("To", { exact: true }).fill("2026-04-01");

  await expect(page.locator("#range-error")).toContainText(/start date/i);
  await expect(page.getByLabel("From", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("To", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(spent(page)).toHaveCount(0);
});

test("switching currency shows that currency's numbers only", async ({ page }) => {
  await page.getByLabel("Currency", { exact: true }).selectOption("EUR");
  await expect(spent(page)).toContainText("€15.00");
  await expect(spent(page)).not.toContainText("$");
});

test("highlights name the biggest skip and the biggest buy", async ({ page }) => {
  await expect(page.getByRole("group", { name: "Biggest skip" })).toContainText("Headphones");
  await expect(page.getByRole("group", { name: "Biggest buy" })).toContainText("Lunch");
});

test("each chart has a table with the same figures, in money or hours", async ({ page }) => {
  const byTag = page.getByRole("figure", { name: /spent and saved by tag/i });
  await byTag.getByText("View as table").click();
  const table = byTag.getByRole("table");
  await expect(table).toContainText("Entertainment");
  await expect(table).toContainText("$100.00");

  await page.getByRole("radio", { name: "Hours" }).check();
  // An exact cell, so "15h" or "25h" could never satisfy it.
  await expect(table.getByRole("cell", { name: "5h", exact: true })).toBeVisible();
  await expect(table).not.toContainText("$100.00");

  const overTime = page.getByRole("figure", { name: /over time/i });
  await overTime.getByText("View as table").click();
  await expect(overTime.getByRole("table")).toBeVisible();
});

test("shows an empty state with a way forward when a currency has nothing in the period", async ({
  page,
}) => {
  await page.getByLabel("Period", { exact: true }).selectOption("custom");
  // 60 to 80 days ago holds no decisions in any currency.
  await page.getByLabel("From", { exact: true }).fill(utcDay(80));
  await page.getByLabel("To", { exact: true }).fill(utcDay(60));
  await page.getByLabel("Currency", { exact: true }).selectOption("EUR");

  await expect(page.getByText("No EUR decisions in this period.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Log a decision" })).toHaveAttribute("href", "/");
  await expect(spent(page)).toHaveCount(0);
});

test("shows a running total of savings and the bought, skipped and waiting counts", async ({ page }) => {
  const status = page.getByRole("region", { name: "Status" });
  await expect(status.getByText("Bought", { exact: true }).locator("..")).toContainText("1");
  await expect(status.getByText("Skipped", { exact: true }).locator("..")).toContainText("1");
  await expect(status.getByText("Waiting", { exact: true }).locator("..")).toContainText("0");

  const money = page.getByRole("figure", { name: "Money saved so far" });
  await expect(money).toBeVisible();
  await money.getByText("View as table").click();
  await expect(money.getByRole("table").getByRole("row").last()).toContainText("$100.00");

  await page.getByLabel("Hours", { exact: true }).check();
  await expect(page.getByRole("figure", { name: "Life-hours reclaimed so far" })).toBeVisible();
});
