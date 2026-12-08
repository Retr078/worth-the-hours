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
