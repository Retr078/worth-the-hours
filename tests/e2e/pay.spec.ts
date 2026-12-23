import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seed, SETTINGS, TAGS } from "./support/seed";
import { openAtPrice } from "./support/purchase";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

test("pay details give a true net rate that can measure purchases", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/settings");
  await page.getByText("Add pay details").click();
  await page.getByLabel("Gross pay (USD)").fill("52000");
  await page.getByLabel("Paid hours per week").fill("40");
  await page.getByLabel("Tax (% of gross pay)").fill("20");
  await page.getByRole("button", { name: "Save pay details" }).click();
  await expect(page.getByRole("group", { name: "Gross against true net" })).toContainText(
    "$20.00 an hour",
  );

  await page.getByRole("radio", { name: /True net/ }).check();
  await page.goto("/");
  await openAtPrice(page);
  await page.getByLabel(/^Price/).fill("100");
  await expect(page.getByText("at $20.00/hour true net")).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
  test(`pay panels have no WCAG A/AA violations in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await seed(page, {
      settings: {
        ...SETTINGS,
        pay: {
          USD: {
            grossMode: "annual",
            grossMinor: 5_200_000,
            paidHoursPerWeek: 40,
            taxPercent: 20,
            workCostsMinor: 0,
            commuteHoursPerWeek: 5,
            prepHoursPerWeek: 0,
            paidWeeksOff: 2,
            unpaidWeeksOff: 0,
          },
        },
      } as typeof SETTINGS,
      tags: TAGS,
    });
    await page.goto("/settings");
    await expect(page.getByRole("radio", { name: /True net/ })).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
}
