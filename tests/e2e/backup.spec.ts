import { expect, test } from "@playwright/test";
import { sampleDecisions, seed, SETTINGS, TAGS } from "./support/seed";

test("a save file restores data after the browser is cleared", async ({ page }, testInfo) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: sampleDecisions() });
  await page.goto("/settings");

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download save file" }).click();
  const path = testInfo.outputPath("save.json");
  await (await downloading).saveAs(path);

  // A fresh page has none of the seed script, like a cleared browser.
  const fresh = await page.context().browser()!.newPage({ baseURL: testInfo.project.use.baseURL });
  await fresh.goto("/");
  await fresh.getByLabel("Upload a save file").setInputFiles(path);
  await fresh.getByRole("button", { name: "Replace my data" }).click();

  await expect(fresh.getByText("Hi, Sam.")).toBeVisible();
  await expect(fresh.getByText("Your save file was restored.")).toBeVisible();
  await expect(fresh.getByRole("main")).toBeFocused();
  await fresh.goto("/history");
  await expect(fresh.getByText("Headphones")).toBeVisible();
  await fresh.close();
});

test("setup offers a download first when this browser already has decisions", async ({ page }) => {
  const noProfile = { activeCurrency: SETTINGS.activeCurrency, rates: SETTINGS.rates };
  await seed(page, { settings: noProfile, tags: TAGS, decisions: sampleDecisions() });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Download save file" })).toBeVisible();
});
