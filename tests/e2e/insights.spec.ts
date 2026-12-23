import { expect, test } from "@playwright/test";
import { decision, seed, SETTINGS, TAGS } from "./support/seed";

test("shows this week on Decide and regret in Analytics", async ({ page }) => {
  const bought = decision({ id: "b1", title: "Lamp", priceMinor: 4000, tagId: "t-fun", outcome: "buy", daysAgo: 10 });
  await seed(page, {
    settings: SETTINGS,
    tags: TAGS,
    decisions: [
      bought,
      decision({ id: "s1", title: "Shoes", priceMinor: 12000, tagId: "t-fun", outcome: "skip", daysAgo: 1 }),
    ],
  });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Last 7 days" }).getByRole("group", { name: "Saved" })).toContainText("$120.00");
  await page.getByRole("button", { name: "I regret it" }).click();

  await page.goto("/analytics");
  const regrets = page.getByRole("region", { name: "Regrets" });
  await expect(regrets).toContainText("100%");
  await expect(regrets.getByRole("listitem")).toContainText("Entertainment");
});
