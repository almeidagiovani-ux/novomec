import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";

const e2eRoot = resolve(process.cwd(), ".tmp", "e2e");
const e2eControlUrl = `file:${resolve(e2eRoot, "control.db").replace(/\\/g, "/")}`;
const e2eDataRoot = resolve(e2eRoot, "data");
process.env.CONTROL_DATABASE_URL = e2eControlUrl;
process.env.NOVOMEC_DATA_ROOT = e2eDataRoot;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command:
      "tsx scripts/test/setup-e2e.ts && node ./node_modules/next/dist/bin/next dev -H 127.0.0.1 -p 3100",
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NOVOMEC_AUTH_SECRET:
        "qa-session-secret-with-at-least-thirty-two-characters",
      CONTROL_DATABASE_URL: e2eControlUrl,
      NOVOMEC_DATA_ROOT: e2eDataRoot,
      EMAIL_PROVIDER: "local",
    },
  },
});
