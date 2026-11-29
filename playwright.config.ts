import { defineConfig, devices } from "@playwright/test";

// A separate port so the suite never collides with a dev server on 3000.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    // WebKit is left out for now: on Linux it needs many system packages (sudo).
  ],
  // A production build is far steadier to test than the dev server, which
  // compiles pages on demand and can make early interactions flaky.
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: BASE_URL,
    // Always start a fresh build, so the suite never runs against a stale server.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
