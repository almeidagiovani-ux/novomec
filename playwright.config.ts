import { defineConfig, devices } from "@playwright/test";
import { scryptSync } from "node:crypto";

const testSalt = Buffer.from("novomec-e2e-salt");
const testHash = `s2.${testSalt.toString("base64url")}.${scryptSync(
  "qa-password",
  testSalt,
  64,
).toString("base64url")}`;
const testUsers = Buffer.from(
  JSON.stringify({ version: 1, users: { qa: testHash } }),
).toString("base64url");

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
    command: "node ./node_modules/next/dist/bin/next dev -H 127.0.0.1 -p 3100",
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NOVOMEC_AUTH_SECRET:
        "qa-session-secret-with-at-least-thirty-two-characters",
      NOVOMEC_AUTH_USERS_B64: testUsers,
    },
  },
});
