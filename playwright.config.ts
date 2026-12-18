import { defineConfig, devices } from "@playwright/test";
import bcrypt from "bcryptjs";
import { loadTestEnv } from "./tests/env";

export const E2E_PASSWORD = "test-pass-123";
const PORT = 3200;
const env = { ...loadTestEnv(), // Next expands $ even in inherited env vars, so escape them like in .env.
  ADMIN_PASSWORD_HASH: bcrypt.hashSync(E2E_PASSWORD, 8).replace(/\$/g, "\\$"), NEXT_DIST_DIR: ".next-e2e" };

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  globalSetup: "./tests/setup-db.ts",
  use: { baseURL: `http://localhost:${PORT}`, acceptDownloads: true, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env,
  },
});
