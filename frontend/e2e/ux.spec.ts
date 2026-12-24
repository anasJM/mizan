import { expect, test, type Page } from "@playwright/test";
import { authFile } from "./accounts";

/**
 * What the UX fixes promise (docs/06-ux-fixes.md), on the volume data: nothing cut without a way to
 * read it, Arabic in the right order, no silent wait. Reads only: nothing is created.
 */

const HEALTH = "**/api/health";
const NOTICE = "Démarrage du serveur…";

test.describe("server waking up", () => {
  test("the login page says so after 3 s, then signs in by itself", async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    let loginSent = false;
    // Render holds the request while the instance starts.
    await page.route(HEALTH, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 7_000));
      await route.continue();
    });
    await page.route("**/api/auth/login", async (route) => {
      loginSent = true;
      await route.fulfill({ status: 401, json: { statusCode: 401, message: "Email ou mot de passe incorrect" } });
    });

    await page.goto("/login");
    await expect(page.getByText(NOTICE)).toHaveCount(0);
    await page.getByLabel("Email").fill("personne@mizan.test");
    await page.getByLabel("Mot de passe", { exact: true }).fill("incorrect");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByRole("button", { name: "Connexion…" })).toBeDisabled();
    await expect(page.getByText(NOTICE)).toBeVisible({ timeout: 4_500 });
    expect(loginSent).toBe(false);

    await expect(page.getByText("Email ou mot de passe incorrect")).toBeVisible({ timeout: 8_000 });
    await expect(page.getByText(NOTICE)).toHaveCount(0);
    await context.close();
  });

  test("an open page says so too, but not for a request that is only slow", async ({ page }) => {
    let healthDelay = 0;
    await page.route(HEALTH, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, healthDelay));
      await route.continue();
    });
    await page.route("**/api/cases?*", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 5_000));
      await route.continue();
    });

    await page.goto("/dossiers");
    await expect(page.locator("tbody a").first()).toBeVisible();
    await expect(page.getByText(NOTICE)).toHaveCount(0);

    healthDelay = 6_000;
    await page.reload();
    await expect(page.getByText(NOTICE)).toBeVisible({ timeout: 6_000 });
    await expect(page.getByText(NOTICE)).toHaveCount(0, { timeout: 10_000 });
  });
});

async function expectNothingClipped(page: Page, url: string) {
  await page.goto(url);
  for (const width of [768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator("tbody a, tbody button").first()).toBeVisible();
    const problems = await page.evaluate(() => {
      const table = document.querySelector<HTMLElement>("[data-slot=table-container]");
      if (!table) return ["no table"];
      const cells = [...table.querySelectorAll<HTMLElement>("th, td")].filter((cell) => cell.offsetWidth > 0);
      return [
        ...(table.scrollWidth > table.clientWidth + 1 ? [`table wider by ${table.scrollWidth - table.clientWidth} px`] : []),
        ...cells.filter((cell) => cell.scrollWidth > cell.clientWidth + 1).map((cell) => `overflow: ${cell.textContent}`),
        ...[...table.querySelectorAll<HTMLElement>("*")]
          .filter(
            (element) =>
              element.offsetWidth > 0 &&
              element.scrollWidth > element.clientWidth + 1 &&
              getComputedStyle(element).textOverflow === "ellipsis" &&
              !element.closest("[title]"),
          )
          .map((element) => `cut without tooltip: ${element.textContent}`),
      ].slice(0, 5);
    });
    expect(problems, `${url} at ${width} px`).toEqual([]);
  }
}

for (const url of ["/dossiers", "/dossiers?status=ALL&overdue=1", "/clients", "/documents"]) {
  test(`${url}: no column cut at any width`, async ({ page }) => {
    await expectNothingClipped(page, url);
  });
}

test("/utilisateurs: no column cut at any width", async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFile("admin") });
  await expectNothingClipped(await context.newPage(), "/utilisateurs");
  await context.close();
});

test("Arabic values start at the left of their column, extension after the file name", async ({ page }) => {
  await page.goto("/documents?tag=volume");
  await expect(page.locator("tbody a").first()).toBeVisible();
  const { misplaced, extensions } = await page.evaluate(() => {
    const arabic = [...document.querySelectorAll<HTMLElement>("tbody [dir=auto]")].filter(
      (element) => element.offsetWidth > 0 && /[\u0600-\u06ff]/.test(element.textContent ?? ""),
    );
    return {
      misplaced: arabic.filter((element) => getComputedStyle(element).textAlign !== "left").length,
      extensions: arabic
        .map((element) => element.nextElementSibling)
        .filter((next) => /^\.(docx|pdf)$/.test(next?.textContent ?? ""))
        .map((next) => {
          const name = next?.previousElementSibling?.getBoundingClientRect();
          return Math.round((next?.getBoundingClientRect().left ?? 0) - (name?.right ?? 0));
        }),
    };
  });
  expect(misplaced).toBe(0);
  expect(extensions.length).toBeGreaterThan(0);
  for (const gap of extensions) expect(Math.abs(gap)).toBeLessThanOrEqual(1);
});

for (const [url, button, submit] of [
  ["/clients", "Nouveau client", "Créer le client"],
  ["/dossiers", "Nouveau dossier", "Créer le dossier"],
  ["/calendrier", "Nouvel événement", "Ajouter l'audience"],
  ["/documents", "Téléverser", "Téléverser"],
] as const) {
  test(`phone: "${submit}" is on screen as soon as the ${url} form opens`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(url);
    await page.getByRole("button", { name: button }).first().click();
    const dialog = page.getByRole("dialog");
    const action = dialog.getByRole("button", { name: submit, exact: true });
    await expect(action).toBeInViewport({ ratio: 1 });
    // The last field can still be reached above it.
    await dialog.evaluate((element) => element.scrollTo(0, element.scrollHeight));
    await expect(action).toBeInViewport({ ratio: 1 });
    const overlap = await dialog.evaluate((element) => {
      const footer = element.querySelector("[data-slot=dialog-footer]")?.getBoundingClientRect().top ?? 0;
      const form = element.querySelector("form")?.getBoundingClientRect().bottom ?? 0;
      return Math.round(form - footer);
    });
    expect(overlap).toBeLessThanOrEqual(0);
  });
}
