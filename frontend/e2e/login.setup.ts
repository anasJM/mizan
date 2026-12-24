import { expect, test as setup } from "@playwright/test";
import { authFile, e2ePassword, EMAILS, type E2eAccount } from "./accounts";

// Signs every account in through the real form and keeps its session for the other tests.
for (const account of Object.keys(EMAILS) as E2eAccount[]) {
  setup(`${account} logs in`, async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(EMAILS[account]);
    await page.getByLabel("Mot de passe", { exact: true }).fill(e2ePassword());
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/tableau-de-bord/);
    await page.context().storageState({ path: authFile(account) });
  });
}
