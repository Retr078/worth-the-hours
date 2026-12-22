import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { decision, seed, SETTINGS, TAGS, utcDay } from "./support/seed";

test("Wait parks an item, which survives a reload and counts as nothing yet", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/");
  await page.getByLabel("What is it?").fill("Lamp");
  await page.getByLabel(/^Price/).fill("30");
  await page.getByLabel("Tag", { exact: true }).selectOption("t-fun");
  await page.getByRole("button", { name: "Wait", exact: true }).click();

  await page.reload();
  await page.getByText("Waiting list (1)").click();
  await expect(page.getByRole("listitem").filter({ hasText: "Lamp" })).toContainText("$30.00");

  await page.goto("/history");
  await expect(page.getByText("Lamp")).toHaveCount(0);
});

test("Wait can be set to 24 hours, and the timer decides when it is asked", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/");
  await page.getByLabel("What is it?").fill("Lamp");
  await page.getByLabel(/^Price/).fill("30");
  await page.getByLabel("Tag", { exact: true }).selectOption("t-fun");
  await page.getByLabel("Wait for").selectOption({ label: "24 hours" });
  await page.getByRole("button", { name: "Wait", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "ask again in 24 hours" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Still thinking it over?" })).toHaveCount(0);
  await page.getByText("Waiting list (1)").click();
  await expect(page.getByRole("listitem").filter({ hasText: "Lamp" })).toContainText(/Asking in (1d|23h)/);
});

test("an item whose timer ran out hours ago is asked about, one still running is not", async ({ page }) => {
  const item = {
    id: "w1",
    title: "Lamp",
    priceMinor: 3000,
    currency: "USD",
    tagId: "t-fun",
    createdAt: new Date(Date.now() - 30 * 3_600_000).toISOString(),
    askAgainOn: utcDay(0),
    askAgainAt: new Date(Date.now() - 3_600_000).toISOString(),
  };
  await seed(page, {
    settings: SETTINGS,
    tags: TAGS,
    waiting: [
      item,
      {
        ...item,
        id: "w2",
        title: "Desk",
        askAgainAt: new Date(Date.now() + 5 * 3_600_000).toISOString(),
      },
    ],
  });
  await page.goto("/");
  await expect(page.getByText(/You waited on “Lamp”/)).toBeVisible();
  await page.getByText("Waiting list (1)").click();
  await expect(page.getByRole("listitem").filter({ hasText: "Desk" })).toContainText(/Asking in (4h|5h)/);

  await page.getByLabel("Wait again for").selectOption({ label: "7 days" });
  await page.getByRole("button", { name: "Wait again" }).click();
  await expect(page.getByRole("heading", { name: "Still thinking it over?" })).toHaveCount(0);
});

test("a due item can be settled, and a follow-up can be put off", async ({ page }) => {
  await seed(page, {
    settings: SETTINGS,
    tags: TAGS,
    decisions: [
      decision({ id: "f1", title: "Headphones", priceMinor: 10000, tagId: "t-fun", outcome: "skip", daysAgo: 10 }),
    ],
    waiting: [
      {
        id: "w1",
        title: "Lamp",
        priceMinor: 3000,
        currency: "USD",
        tagId: "t-fun",
        createdAt: new Date(Date.now() - 4 * 86_400_000).toISOString(),
        askAgainOn: utcDay(1),
      },
    ],
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Looking back" })).toHaveCount(0);
  await page.getByRole("button", { name: "Skip it" }).click();

  await page.getByRole("button", { name: "Ask me later" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Wait", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Looking back" })).toHaveCount(0);

  await page.goto("/history");
  await expect(page.getByRole("listitem").filter({ hasText: "Lamp" })).toContainText("Skipped");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the waiting card and list have no WCAG A/AA violations in ${colorScheme} mode`, async ({ page }) => {
    const item = {
      id: "w1",
      title: "Lamp",
      priceMinor: 3000,
      currency: "USD",
      tagId: "t-fun",
      createdAt: new Date(Date.now() - 4 * 86_400_000).toISOString(),
      askAgainOn: utcDay(1),
    };
    await seed(page, {
      settings: SETTINGS,
      tags: TAGS,
      waiting: [item, { ...item, id: "w2", title: "Desk", askAgainOn: utcDay(-2) }],
    });
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await page.getByText("Waiting list (1)").click();

    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
  });
}
