import { expect, test } from "@playwright/test";
import { seed, SETTINGS, TAGS } from "./support/seed";
import { fillPurchase, openAtPrice } from "./support/purchase";

test("a new user completes setup, decides on two purchases and finds them in history and analytics", async ({
  page,
}) => {
  // First use: setup comes before anything else, and the app is hidden until it is done.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Time-Cost" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);

  await page.getByLabel("Your name").fill("Sam");
  await page.getByLabel("Time zone").selectOption("UTC");
  await page.getByLabel(/hourly rate/i).fill("20");
  await page.getByRole("radio", { name: "Full time" }).check();
  await page.getByRole("button", { name: "Get started" }).click();
  await expect(page.getByText("Hi, Sam.")).toBeVisible();

  // Skip headphones: the preview shows the hours before anything is saved.
  const nav = page.getByRole("navigation", { name: "Main" });
  await fillPurchase(page, { title: "Headphones", price: "100", tag: "Entertainment" });
  await expect(page.getByText("5h of work")).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /Skipped .Headphones.\. You saved \$100\.00/ }),
  ).toBeVisible();

  // Buy lunch.
  await fillPurchase(page, { title: "Lunch", price: "20", tag: "Eating out" });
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
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/");
  await openAtPrice(page);
  await page.getByLabel(/^Price/).fill("abc");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("alert").filter({ hasText: /valid amount/i })).toBeVisible();
  await expect(page.getByLabel(/^Price/)).toHaveAttribute("aria-invalid", "true");
});

test("context chips are saved with the real logging time", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/");
  await fillPurchase(page, { title: "Lamp", price: "30", tag: "Entertainment", mood: "Bored" });
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Skipped" })).toBeVisible();

  const saved = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem("timecost.decisions.v1") ?? "[]"),
  );
  expect(saved[0].context).toEqual({ mood: "bored" });
  expect(saved[0].loggedAt).toEqual(expect.any(String));
});
