import { defineConfig, devices } from "@playwright/test";
import { authFile, EMAILS, ROLES } from "./e2e/accounts";

/**
 * Smoke tests of the core flows, once per role. Needs `npm run seed:volume` in backend/ (accounts
 * and cases) and E2E_PASSWORD in backend/.env. Local only: they write to the mizan-dev database.
 *
 * `npm run test:e2e` starts both apps from a production build, or uses the ones already running on
 * ports 3000 and 3001.
 */
export default defineConfig({
  testDir: "./e2e",
  // One worker per role. The backend analyses one document at a time, so more would only wait.
  workers: 3,
  // No retry: a flow that only works the second time is a bug to look at.
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:3000",
    viewport: { width: 1440, height: 900 },
    locale: "fr-FR",
    timezoneId: "Africa/Casablanca",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    actionTimeout: 15_000,
  },
  projects: [
    { name: "login", testMatch: "login.setup.ts" },
    ...ROLES.map((role) => ({
      name: role,
      testMatch: "core-flows.spec.ts",
      dependencies: ["login"],
      use: { storageState: authFile(role) },
    })),
    { name: "ux", testMatch: /ux.*\.spec\.ts/, fullyParallel: true, dependencies: ["login"], use: { storageState: authFile("lawyer") } },
  ],
  webServer: [
    {
      command: "npm run build && npm run start:prod",
      cwd: "../backend",
      url: "http://localhost:3001/health",
      reuseExistingServer: true,
      timeout: 180_000,
    },
    {
      command: "npm run build && npm run start",
      // Shows "Essayer la démo", and warns the assistant's account like the public demo account. The
      // password is not the real one: the tests answer that sign-in themselves.
      env: { NEXT_PUBLIC_DEMO_EMAIL: EMAILS.assistant, NEXT_PUBLIC_DEMO_PASSWORD: "not-the-real-one" },
      url: "http://localhost:3000/login",
      reuseExistingServer: true,
      timeout: 240_000,
    },
  ],
});
