import { expect, test } from "@playwright/test";
import { SETTINGS, TAGS, seed } from "./support/seed";

const PAGES = [
  { label: "Decide", path: "/", heading: "Is it worth the hours?" },
  { label: "History", path: "/history", heading: "History" },
  { label: "Analytics", path: "/analytics", heading: "Analytics" },
  { label: "Settings", path: "/settings", heading: "Settings" },
];

test.beforeEach(async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS, decisions: [] });
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("shows the top navigation and not the tab bar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    // Hidden navigation is removed from the accessibility tree.
    await expect(page.getByRole("navigation", { name: "Tab bar" })).toHaveCount(0);
  });

  test("moves between every page and marks the current one", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });

    for (const { label, path, heading } of PAGES) {
      await nav.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL((url) => url.pathname === path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    }
  });

  test("sets the page title for each route", async ({ page }) => {
    await page.goto("/analytics");
    await expect(page).toHaveTitle("Analytics · Time-Cost");
    await page.goto("/");
    await expect(page).toHaveTitle("Decide · Time-Cost");
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("shows a bottom tab bar and not the top navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Tab bar" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  });

  test("pins the tab bar to the bottom edge", async ({ page }) => {
    await page.goto("/history");
    const box = await page.getByRole("navigation", { name: "Tab bar" }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeGreaterThanOrEqual(660);
    expect(box!.width).toBeGreaterThanOrEqual(370);
  });

  test("moves between every page with the tab bar", async ({ page }) => {
    await page.goto("/");
    const tabs = page.getByRole("navigation", { name: "Tab bar" });

    for (const { label, path, heading } of PAGES) {
      await tabs.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL((url) => url.pathname === path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(tabs.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    }
  });

  test("lets the page scroll far enough that the tab bar never covers the last control", async ({ page }) => {
    await page.goto("/");
    const skip = page.getByRole("button", { name: "Skip" });
    await expect(skip).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

    const tabBox = await page.getByRole("navigation", { name: "Tab bar" }).boundingBox();
    const hint = page.getByText(/buy records what you spend/i);
    const hintBox = await hint.boundingBox();
    expect(hintBox!.y + hintBox!.height).toBeLessThanOrEqual(tabBox!.y);
  });
});
