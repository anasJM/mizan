import { defineConfig, devices } from "@playwright/test";

/**
 * Screenshots and layout measures of every page (`npm run screens`), for the before / after of each
 * UX batch. Uses the running apps and the sessions saved by `npm run test:e2e`.
 * Results: frontend/screens/<role>/<page>-<width>.png and frontend/screens/<role>.json (git-ignored).
 */
export default defineConfig({
  testDir: "./e2e/screens",
  workers: 3,
  fullyParallel: true,
  timeout: 170_000,
  reporter: "line",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:3000",
    locale: "fr-FR",
    timezoneId: "Africa/Casablanca",
    actionTimeout: 10_000,
  },
});
