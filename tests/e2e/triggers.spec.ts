import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { decision, sampleDecisions, seed, SETTINGS, TAGS } from "./support/seed";

const logged = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    decision({
      id: `l${i}`,
      title: `Thing ${i}`,
      priceMinor: 1500,
      tagId: "t-fun",
      outcome: i % 3 === 0 ? "skip" : "buy",
      daysAgo: 1 + (i % 6),
      loggedAt: true,
      context: { mood: i % 2 === 0 ? "bored" : "happy" },
    }),
  );

test("patterns stay locked, and say why, while entries lack logging times", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: sampleDecisions() });
  await page.goto("/analytics");
  await expect(page.getByRole("heading", { name: "Patterns in when you buy" })).toBeVisible();
  await expect(page.getByText(/15 more entries/)).toBeVisible();
  await expect(page.getByRole("table", { name: /time of day and weekday/i })).toHaveCount(0);
});

test("patterns unlock at 15 entries with a heatmap and context rates", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: logged(15) });
  await page.goto("/analytics");
  const heat = page.getByRole("table", { name: /time of day and weekday/i });
  await expect(heat).toBeVisible();
  await expect(heat.getByRole("row")).toHaveCount(7);
  await expect(page.getByRole("table", { name: /by context/i })).toContainText("Bored");
  await expect(page.getByText(/not causes/i)).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`unlocked patterns have no WCAG A/AA violations in ${colorScheme} mode`, async ({ page }) => {
    await seed(page, { settings: SETTINGS, tags: TAGS, decisions: logged(20) });
    await page.emulateMedia({ colorScheme });
    await page.goto("/analytics");
    await expect(page.getByRole("table", { name: /time of day and weekday/i })).toBeVisible();
    await expect(page.locator(".recharts-surface").first()).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
  });
}
