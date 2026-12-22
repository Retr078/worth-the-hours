import { expect, test } from "@playwright/test";
import { seed, SETTINGS, TAGS } from "./support/seed";

test("the theme chosen in Settings survives a reload and beats the system", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/\bdark\b/);

  await page.getByRole("radio", { name: "Dark" }).check();
  await expect(html).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);

  await page.getByRole("radio", { name: "System" }).check();
  await expect(html).not.toHaveClass(/\bdark\b/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveClass(/\bdark\b/);
});

for (const [button, kind] of [["Skip", "skip"], ["Buy", "buy"], ["Wait", "wait"]] as const) {
  test(`${button} plays its animation without blocking the next entry`, async ({ page }) => {
    await seed(page, { settings: SETTINGS, tags: TAGS });
    await page.goto("/");
    await page.getByLabel("What is it?").fill("Lamp");
    await page.getByLabel(/^price/i).fill("120");
    await page.getByLabel("Tag", { exact: true }).selectOption("t-fun");
    await page.getByRole("button", { name: button, exact: true }).click();

    const effect = page.locator(`[data-effect="${kind}"]`);
    await expect(effect).toBeVisible();
    await page.getByLabel("What is it?").fill("Next thing");
    await expect(effect).toHaveCount(0);
  });
}
