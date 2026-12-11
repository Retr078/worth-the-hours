import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seed, SETTINGS, TAGS } from "./support/seed";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const PAY = {
  grossMode: "annual",
  grossMinor: 5_200_000,
  paidHoursPerWeek: 40,
  taxPercent: 20,
  workCostsMinor: 0,
  commuteHoursPerWeek: 0,
  prepHoursPerWeek: 0,
  paidWeeksOff: 0,
  unpaidWeeksOff: 0,
};
const withPay = { ...SETTINGS, pay: { USD: PAY } } as typeof SETTINGS;

test("a yearly subscription shows the workdays it costs", async ({ page }) => {
  await seed(page, { settings: withPay, tags: TAGS });
  await page.goto("/settings");
  await page.getByLabel("Bill name").fill("Cloud");
  await page.getByLabel("How often").selectOption("annual");
  await page.getByLabel("Yearly amount (USD)").fill("480");
  await page.getByLabel("This is a subscription").check();
  await page.getByRole("button", { name: "Add bill" }).click();

  await expect(page.getByRole("region", { name: "Subscription drain (USD)" })).toContainText(
    "3 workdays a year",
  );
});

for (const scheme of ["light", "dark"] as const) {
  test(`subscriptions have no WCAG A/AA violations in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await seed(page, {
      settings: {
        ...withPay,
        bills: [{ id: "v", name: "Video", amountMinor: 2000, currency: "USD", subscription: true }],
      } as typeof SETTINGS,
      tags: TAGS,
    });
    await page.goto("/settings");
    await page.getByRole("heading", { name: "Subscription drain (USD)" }).waitFor();

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
}
