import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seed, SETTINGS, TAGS } from "./support/seed";
import { openAtPrice } from "./support/purchase";

test("works out the hourly rate from monthly income during first-use setup", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Time-Cost" })).toBeVisible();

  await page.getByLabel("Your name").fill("Sam");
  await page.getByLabel("Time zone").selectOption("Asia/Tokyo");
  await page.getByRole("radio", { name: "Per month" }).check();
  await page.getByLabel(/monthly income/i).fill("3500");
  await page.getByLabel("Working days per month").fill("21");
  await expect(page.getByText(/\$20\.83 per hour/)).toBeVisible();
  await page.getByRole("radio", { name: "Full time" }).check();
  await page.getByRole("button", { name: "Get started" }).click();

  // The app opens, and the derived rate is what the preview uses (100 / 20.83 = 4h 48m).
  await expect(page.getByText("Hi, Sam.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await openAtPrice(page);
  await page.getByLabel(/^Price/).fill("100");
  await expect(page.getByText(/4h 48m of work/)).toBeVisible();
  await expect(page.getByText("at $20.83/hour")).toBeVisible();
});

test("asks for setup only once, and keeps the answers after a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Your name").fill("Sam");
  await page.getByLabel("Time zone").selectOption("Europe/Berlin");
  await page.getByLabel(/hourly rate/i).fill("20");
  await page.getByRole("radio", { name: "Full time" }).check();
  await page.getByRole("button", { name: "Get started" }).click();
  await expect(page.getByText("Hi, Sam.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Hi, Sam.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Welcome to Time-Cost" })).toHaveCount(0);

  await page.goto("/settings");
  await expect(page.getByLabel("Your name")).toHaveValue("Sam");
  await expect(page.getByLabel("Time zone")).toHaveValue("Europe/Berlin");
});

test("setup comes first on every page, not only the home page", async ({ page }) => {
  for (const path of ["/history", "/analytics", "/settings"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Welcome to Time-Cost" })).toBeVisible();
  }
});

test("will not start without a name and points at the field", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/hourly rate/i).fill("20");
  await page.getByRole("radio", { name: "Full time" }).check();
  await page.getByRole("button", { name: "Get started" }).click();

  await expect(page.getByRole("alert").filter({ hasText: /enter your name/i })).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(/hourly rate/i)).not.toHaveAttribute("aria-invalid");
  await expect(page.getByRole("heading", { name: "Welcome to Time-Cost" })).toBeVisible();
});

test("marks only the schedule field that is wrong when income is monthly", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Your name").fill("Sam");
  await page.getByRole("radio", { name: "Per month" }).check();
  await page.getByLabel(/monthly income/i).fill("3500");
  await page.getByLabel("Hours per day").fill("30");
  await page.getByRole("radio", { name: "Full time" }).check();
  await page.getByRole("button", { name: "Get started" }).click();

  await expect(page.getByLabel("Hours per day")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(/monthly income/i)).not.toHaveAttribute("aria-invalid");
});

test("a returning user skips setup and can change their time zone later", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Welcome to Time-Cost" })).toHaveCount(0);

  await page.getByLabel("Time zone").selectOption("America/New_York");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Settings saved." })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Time zone")).toHaveValue("America/New_York");
});

test("saving twice announces the message again", async ({ page }) => {
  await seed(page, { settings: SETTINGS, tags: TAGS });
  await page.goto("/settings");
  const saved = page.getByText("Settings saved.");

  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(saved).toBeVisible();
  const handle = await saved.elementHandle();

  await page.getByRole("button", { name: "Save settings" }).click();
  // The text element is re-created, which is what makes a screen reader read it again.
  await expect.poll(async () => handle?.evaluate((node) => node.isConnected)).toBe(false);
  await expect(saved).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
  test(`the setup screen has no WCAG A/AA violations in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Welcome to Time-Cost" })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    expect(
      results.violations.map((v) => ({
        rule: v.id,
        impact: v.impact,
        targets: v.nodes.map((n) => n.target.join(" ")),
      })),
    ).toEqual([]);
  });
}

test("asks part-time workers for their hours", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Your name").fill("Sam");
  await page.getByLabel(/hourly rate/i).fill("20");
  await page.getByRole("button", { name: "Get started" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /full time or part time/i })).toBeVisible();

  await page.getByRole("radio", { name: "Part time" }).check();
  await page.getByLabel("Hours per day").fill("4");
  await page.getByLabel("Working days per month").fill("12");
  await page.getByRole("button", { name: "Get started" }).click();
  await expect(page.getByText("Hi, Sam.")).toBeVisible();
});
