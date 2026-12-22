import { expect, test, type Page } from "@playwright/test";
import { decision, seed, SETTINGS, TAGS } from "./support/seed";

const ROUTES = ["/", "/analytics", "/history", "/settings"];
const HOSTILE = `<img src=x onerror="window.__pwned=1">`;

/** Everything the page was stopped from doing by its Content-Security-Policy. */
async function watchViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/content.security.policy/i.test(message.text())) violations.push(message.text());
  });
  await page.exposeFunction("__violation", (text: string) => void violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { __violation(text: string): void }).__violation(
        `${event.violatedDirective} ${event.blockedURI}`,
      );
    });
  });
  return violations;
}

test("sends security headers and hides the framework", async ({ page }) => {
  const headers = (await page.goto("/"))!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).not.toContain("unsafe-eval");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("every page works under the policy and contacts no other origin", async ({ page, baseURL }) => {
  const violations = await watchViolations(page);
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && new URL(url).origin !== new URL(baseURL!).origin) elsewhere.push(url);
  });
  await seed(page, {
    settings: SETTINGS,
    tags: TAGS,
    decisions: [decision({ id: "d1", title: "Lamp", priceMinor: 3000, tagId: "t-fun", outcome: "buy", daysAgo: 1 })],
  });

  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await page.goto("/analytics");
  await expect(page.locator(".recharts-surface").first()).toBeVisible();

  expect(violations).toEqual([]);
  expect(elsewhere).toEqual([]);
});

test("markup typed into names is shown as text and never run", async ({ page }) => {
  await seed(page, {
    settings: { ...SETTINGS, profile: { name: HOSTILE, timeZone: "UTC" } },
    tags: [{ id: "t-fun", name: HOSTILE.slice(0, 30) }],
    decisions: [decision({ id: "d1", title: HOSTILE, priceMinor: 3000, tagId: "t-fun", outcome: "buy", daysAgo: 1 })],
  });

  await page.goto("/history");
  await expect(page.getByText(HOSTILE).first()).toBeVisible();
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main img")).toHaveCount(0);
  }
  expect(await page.evaluate(() => (window as { __pwned?: number }).__pwned)).toBeUndefined();
});

test("damaged settings are kept until the user chooses to start over", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("timecost.settings.v1", "{broken");
      sessionStorage.setItem("seeded", "1");
    }
  });
  await page.goto("/");
  const stored = () => page.evaluate(() => localStorage.getItem("timecost.settings.v1"));

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download stored data" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("time-cost-stored-data.json");
  await page.getByRole("button", { name: "Start over" }).click();
  expect(await stored()).toBe("{broken");

  await page.getByRole("button", { name: "Delete my settings" }).click();
  expect(await stored()).toBeNull();
  await expect(page.getByLabel(/name/i).first()).toBeVisible();
});
