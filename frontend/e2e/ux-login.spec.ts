import { expect, test, type Page } from "@playwright/test";

/**
 * The login page itself. The tests answer the sign-in: the real one allows 5 a minute per account,
 * and login.setup.ts already goes through it.
 */

const REFUSED = "Email ou mot de passe incorrect";
const password = (page: Page) => page.getByLabel("Mot de passe", { exact: true });

async function fillIn(page: Page) {
  await page.getByLabel("Email").fill("personne@mizan.test");
  await password(page).fill("not-a-real-one");
}

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the password can be shown and hidden, without sending the form", async ({ page }) => {
    let sent = false;
    await page.route("**/api/auth/login", (route) => {
      sent = true;
      return route.abort();
    });
    await page.goto("/login");
    await fillIn(page);
    await expect(password(page)).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
    await expect(password(page)).toHaveAttribute("type", "text");
    await expect(password(page)).toHaveValue("not-a-real-one");
    await page.getByRole("button", { name: "Masquer le mot de passe" }).click();
    await expect(password(page)).toHaveAttribute("type", "password");
    expect(sent).toBe(false);
  });

  test("after a refusal, the password is selected, ready to be typed again", async ({ page }) => {
    await page.route("**/api/auth/login", (route) =>
      route.fulfill({ status: 401, json: { statusCode: 401, message: REFUSED } }),
    );
    await page.goto("/login");
    await fillIn(page);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByText(REFUSED)).toBeVisible();
    await expect(password(page)).toBeFocused();
    await page.keyboard.type("other");
    await expect(password(page)).toHaveValue("other");
    await expect(page.getByRole("button", { name: "Se connecter" })).toBeEnabled();
  });

  for (const width of [375, 768, 1024, 1440]) {
    test(`fits at ${width} px, with the form in view`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 375 ? 667 : 768 });
      await page.goto("/login");
      await expect(page.getByRole("heading", { level: 1, name: "Connexion" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Se connecter" })).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("img", { name: "Mizan AI" })).toBeInViewport({ ratio: 1 });
      await expect(page.getByText("Des documents lus pour vous")).toBeVisible({ visible: width >= 1024 });
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(sideways).toBeLessThanOrEqual(0);
    });
  }
});

test("the button stays busy until the next page is there", async ({ page, context }) => {
  const cookies = await context.cookies();
  await context.clearCookies();
  await page.route("**/api/auth/login", async (route) => {
    await context.addCookies(cookies);
    await route.fulfill({ json: {} });
  });
  // The next page comes only when the test says so.
  let asked = false;
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/tableau-de-bord*", async (route) => {
    asked = true;
    await released;
    await route.continue();
  });
  await page.goto("/login");
  await fillIn(page);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect.poll(() => asked).toBe(true);
  // Signed in, still waiting for the page: not clickable again, now or a moment later.
  const busy = page.getByRole("button", { name: "Connexion…" });
  await expect(busy).toBeDisabled();
  await page.waitForTimeout(500);
  await expect(busy).toBeDisabled({ timeout: 1 });
  release();
  await expect(page).toHaveURL(/\/tableau-de-bord$/);
  await expect(page.getByRole("button", { name: /Connexion…|Se connecter/ })).toHaveCount(0);
});
