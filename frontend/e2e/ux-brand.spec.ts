import { expect, test, type Locator, type Page } from "@playwright/test";
import { authFile, EMAILS } from "./accounts";

/** The brand kit (docs/brand/BRAND.md): fonts, files for sharing and installing, and the demo account. */

/** The fonts the browser really used for an element's text, not the ones its CSS asks for. */
async function renderedFonts(page: Page, locator: Locator): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  await locator.evaluate((element) => element.setAttribute("data-font-check", ""));
  const { root } = await session.send("DOM.getDocument");
  const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector: "[data-font-check]" });
  const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
  await locator.evaluate((element) => element.removeAttribute("data-font-check"));
  await session.detach();
  return fonts.map(({ familyName }) => familyName);
}

test("titles are in Manrope, the interface in Inter, Arabic in IBM Plex Sans Arabic", async ({ page }) => {
  await page.goto("/dossiers");
  const title = page.getByRole("heading", { level: 1, name: "Dossiers" });
  await expect(title).toBeVisible();
  const link = page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Clients" });
  const arabic = page.locator("main td bdi, main td [dir=auto]").filter({ hasText: /^[\u0600-\u06ff ]+$/, visible: true });
  await expect(arabic.first()).toBeVisible();
  await expect.poll(async () => (await renderedFonts(page, title)).join()).toMatch(/^Manrope[^,]*$/);
  await expect.poll(async () => (await renderedFonts(page, link)).join()).toMatch(/^Inter[^,]*$/);
  // The spaces come from Inter: the Arabic font only holds Arabic letters. Only the letters are checked.
  await arabic.first().evaluate((element) => (element.textContent = element.textContent.replaceAll(" ", "")));
  await expect.poll(async () => (await renderedFonts(page, arabic.first())).join()).toMatch(/^IBM Plex Sans Arabic[^,]*$/);
});

test("the icons, the manifest and the share image are served, signed out too", async ({ playwright, baseURL }) => {
  // Without this, it would be signed in like the other tests, and /login would open the dashboard.
  const visitor = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const html = await (await visitor.get("/login")).text();
  expect(html).toContain("<title>Connexion · Mizan AI</title>");
  expect(html).toMatch(/<meta property="og:image" content="https:\/\/[^"]+\/opengraph-image/);
  const manifest = await (await visitor.get("/manifest.webmanifest")).json();
  const files = ["/opengraph-image.jpg", "/icon.svg", "/favicon.ico", "/apple-icon.png", ...manifest.icons.map((icon: { src: string }) => icon.src)];
  for (const file of files) {
    const response = await visitor.get(file);
    expect(response.status(), file).toBe(200);
    expect(response.headers()["content-type"], file).toMatch(/^image\//);
  }
  await visitor.dispose();
});

// Both need NEXT_PUBLIC_DEMO_EMAIL in the build: playwright.config.ts sets it when it starts the app.
test.describe("demo account", () => {
  test.describe("signed out", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("one click signs in with it, after one short line", async ({ page }) => {
      let sent: unknown = null;
      await page.route("**/api/auth/login", (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill({ status: 401, json: { statusCode: 401, message: "Email ou mot de passe incorrect" } });
      });
      await page.goto("/login");
      const demo = page.getByRole("region", { name: "Compte de démonstration" });
      await expect(demo).toContainText("Compte partagé, documents fictifs uniquement.");
      await demo.getByRole("button", { name: "Essayer la démo" }).click();
      await expect.poll(() => sent).toMatchObject({ email: EMAILS.assistant });
    });
  });

  for (const { role, warned } of [
    { role: "assistant", warned: true },
    { role: "lawyer", warned: false },
  ] as const) {
    test.describe(role, () => {
      test.use({ storageState: authFile(role) });

      test(warned ? "is warned before sending a file" : "another account is not", async ({ page }) => {
        await page.goto("/documents");
        await page.getByRole("button", { name: "Téléverser" }).first().click();
        const dialog = page.getByRole("dialog");
        await expect(dialog.getByText("Choisir un dossier")).toBeVisible();
        await expect(dialog.getByText("Leur texte est envoyé à des services d'IA externes")).toHaveCount(warned ? 1 : 0);
      });
    });
  }
});
