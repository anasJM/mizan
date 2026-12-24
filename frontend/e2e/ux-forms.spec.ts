import { expect, test, type Page } from "@playwright/test";
import type { Case, CaseListItem, Client, Paginated } from "../src/lib/types";
import { authFile } from "./accounts";

/**
 * Batch 4 of the UX fixes (docs/06-ux-fixes.md): the forms, the client's one above all, and undoing
 * a deleted deadline. Only the deadline tests write, to a case of the volume data, and clean up.
 */

async function getJson<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`/api${path}`);
  expect(response.ok(), path).toBe(true);
  return (await response.json()) as T;
}

/** Two people with a CIN, on the volume data. */
async function clientsWithCin(page: Page): Promise<(Client & { cin: string })[]> {
  const { data } = await getJson<Paginated<Client>>(page, "/clients?limit=100&type=PERSON");
  return data.filter((client): client is Client & { cin: string } => !!client.cin);
}

const question = (page: Page) => page.getByRole("alertdialog", { name: "Abandonner la saisie ?" });

test.describe("a filled form", () => {
  for (const [url, button, field] of [
    ["/clients", "Nouveau client", "Prénom *"],
    ["/dossiers", "Nouveau dossier", "Intitulé *"],
    ["/calendrier", "Nouvel événement", "Intitulé *"],
    ["/documents", "Téléverser", "Titre"],
  ] as const) {
    test(`${button}: Escape and a click outside ask first`, async ({ page }) => {
      await page.goto(url);
      const form = page.getByRole("dialog");
      const open = () => page.getByRole("main").getByRole("button", { name: button }).first().click();

      // Nothing typed: closed at once.
      await open();
      await expect(form.getByLabel(field)).toBeEditable();
      await page.keyboard.press("Escape");
      await expect(form).toHaveCount(0);

      await open();
      await form.getByLabel(field).fill("Texte à garder");
      await page.keyboard.press("Escape");
      await expect(question(page).getByRole("button", { name: "Continuer la saisie" })).toBeFocused();
      await page.keyboard.press("Escape"); // answers "Continuer"
      await expect(question(page)).toHaveCount(0);
      await expect(form.getByLabel(field)).toHaveValue("Texte à garder");
      await expect(form.getByLabel(field)).toBeFocused();

      await page.mouse.click(5, 450);
      await question(page).getByRole("button", { name: "Continuer la saisie" }).click();
      await expect(form.getByLabel(field)).toHaveValue("Texte à garder");

      await form.getByRole("button", { name: "Fermer" }).click();
      await question(page).getByRole("button", { name: "Abandonner" }).click();
      await expect(form).toHaveCount(0);

      // Empty again, without the question; "Annuler" never asks.
      await open();
      await expect(question(page)).toHaveCount(0);
      await expect(form.getByLabel(field)).toHaveValue("");
      await form.getByLabel(field).fill("Autre texte");
      await form.getByRole("button", { name: "Annuler" }).click();
      await expect(form).toHaveCount(0);
      await expect(question(page)).toHaveCount(0);
    });
  }

  test("can't be closed by accident while it is being saved, and closes once saved", async ({ page }) => {
    const [existing] = await clientsWithCin(page);
    let answer = () => {};
    const waiting = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/clients", async (route) => {
      await waiting;
      await route.fulfill({ status: 201, json: existing });
    });
    await page.goto("/clients");
    await page.getByRole("main").getByRole("button", { name: "Nouveau client" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Prénom *").fill("Salma");
    await form.getByLabel("Nom *", { exact: true }).fill("Essai");
    await form.getByRole("button", { name: "Créer le client" }).click();
    await page.keyboard.press("Escape");
    await expect(form).toBeVisible();
    await expect(question(page)).toHaveCount(0);
    answer();
    await expect(page).toHaveURL(new RegExp(`/clients/${existing.id}$`));
    await expect(form).toHaveCount(0);
  });

  test("the event's button names what is added", async ({ page }) => {
    await page.goto("/calendrier");
    await page.getByRole("main").getByRole("button", { name: "Nouvel événement" }).click();
    const form = page.getByRole("dialog");
    for (const [type, label] of [
      ["Rendez-vous", "Ajouter le rendez-vous"],
      ["Rappel", "Ajouter le rappel"],
      ["Audience", "Ajouter l'audience"],
    ]) {
      await form.getByLabel("Type *").click();
      await page.getByRole("option", { name: type }).click();
      await expect(form.getByRole("button", { name: label })).toBeVisible();
    }
  });
});

test.describe("client form", () => {
  const openForm = async (page: Page) => {
    await page.goto("/clients");
    await page.getByRole("main").getByRole("button", { name: "Nouveau client" }).click();
    return page.getByRole("dialog");
  };

  test("says whose CIN it is while typing, not for the client's own", async ({ page, context }) => {
    const [first, second] = await clientsWithCin(page);
    const form = await openForm(page);
    await form.getByLabel("CIN").fill(first.cin.toLowerCase());
    await expect(form.getByRole("status")).toContainText(`Ce CIN est déjà celui de ${first.displayName}`);
    const opened = context.waitForEvent("page");
    await form.getByRole("link", { name: "Ouvrir sa fiche" }).click();
    await expect(await opened).toHaveURL(new RegExp(`/clients/${first.id}$`));
    await expect(form.getByLabel("CIN")).toHaveValue(first.cin.toLowerCase());
    await form.getByLabel("CIN").fill("ZZ99999999");
    await expect(form.getByRole("status")).toHaveCount(0);

    await page.goto(`/clients/${second.id}`);
    const looked = page.waitForResponse((response) => response.url().includes(`cin=${second.cin}`));
    await page.getByRole("button", { name: "Modifier" }).first().click();
    await looked;
    await expect(form.getByRole("status")).toHaveCount(0);
    await form.getByLabel("CIN").fill(first.cin);
    await expect(form.getByRole("status")).toContainText(first.displayName);
  });

  test("the number searched is exact, whole and well formed", async ({ page }) => {
    const [first] = await clientsWithCin(page);
    const { data } = await getJson<Paginated<Client>>(page, `/clients?status=ALL&cin=${first.cin}`);
    expect(data.map(({ id }) => id)).toEqual([first.id]);
    for (const query of ["cin=1234", "cin[$ne]=A1", "ice=12", "ice[$gt]=0"]) {
      const response = await page.request.get(`/api/clients?${query}`);
      expect(response.status(), query).toBe(400);
    }
  });

  test("writes phone numbers the same way, and the list finds them however they are typed", async ({ page }) => {
    const form = await openForm(page);
    const phone = form.getByLabel("Téléphone");
    for (const [typed, shown] of [
      ["0612345678", "+212 6 12 34 56 78"],
      ["06.12.34.56.78", "+212 6 12 34 56 78"],
      ["00212522334455", "+212 5 22 33 44 55"],
      ["+33 1 23 45 67 89", "+33 1 23 45 67 89"],
      ["0612", "0612"],
    ]) {
      await phone.fill(typed);
      await phone.blur();
      await expect(phone).toHaveValue(shown);
    }

    const { data } = await getJson<Paginated<Client>>(page, "/clients?limit=100");
    const known = data.find((client) => /^\+212 6 /.test(client.phone ?? ""))!;
    const local = `0${known.phone!.replace(/\D/g, "").slice(3)}`;
    const found = await getJson<Paginated<Client>>(page, `/clients?q=${local}`);
    expect(found.data.map(({ id }) => id)).toContain(known.id);
    expect(found.total).toBeLessThan(data.length);
  });

  test("« Créer et ouvrir un dossier » goes on with the case, over the client's page", async ({ page, browser }) => {
    const [existing] = await clientsWithCin(page);
    let sent: Record<string, unknown> = {};
    await page.route("**/api/clients", (route) => {
      sent = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: existing });
    });
    const form = await openForm(page);
    await form.getByLabel("Prénom *").fill("Salma");
    await form.getByLabel("Nom *", { exact: true }).fill("Essai");
    await form.getByLabel("Téléphone").fill("0612345678");
    await form.getByRole("button", { name: "Créer et ouvrir un dossier" }).click();

    const caseForm = page.getByRole("dialog", { name: "Nouveau dossier" });
    await expect(caseForm).toContainText(existing.displayName);
    expect(sent.phone).toBe("+212 6 12 34 56 78");
    await expect(page).toHaveURL(new RegExp(`/clients/${existing.id}$`));
    await caseForm.getByLabel("Intitulé *").fill("Bail");
    await expect(caseForm.getByLabel("Intitulé *")).toHaveValue("Bail");
    await caseForm.getByRole("button", { name: "Annuler" }).click();
    await expect(page.getByRole("heading", { name: existing.displayName })).toBeVisible();
    // The page can be used again (no invisible layer left by the two forms), and the next case is free.
    await page.getByRole("banner").getByRole("button", { name: "Nouveau", exact: true }).click();
    await page.getByRole("menuitem", { name: "Dossier" }).click();
    await expect(caseForm.getByText("Choisir un client")).toBeVisible();

    const context = await browser.newContext({ storageState: authFile("assistant") });
    const assistant = await openForm(await context.newPage());
    await expect(assistant.getByRole("button", { name: "Créer le client" })).toBeVisible();
    await expect(assistant.getByRole("button", { name: "Créer et ouvrir un dossier" })).toHaveCount(0);
    await context.close();
  });
});

test.describe("case tabs", () => {
  test("a deleted deadline comes back with « Annuler », as it was", async ({ page }) => {
    const { data } = await getJson<Paginated<CaseListItem>>(page, "/cases?limit=1&type=CIVIL&status=OPEN");
    const path = `/api/cases/${data[0].id}/deadlines`;
    const stamp = Date.now().toString(36).toUpperCase();
    const created: Record<string, string> = {};
    const mine = (kase: Case) => kase.deadlines.filter(({ title }) => title.endsWith(stamp));
    try {
      for (const [title, done] of [["Undo à faire", false], ["Undo terminée", true]] as const) {
        const kase = (await (await page.request.post(path, { data: { title: `${title} ${stamp}`, dueDate: "2030-05-06" } })).json()) as Case;
        created[title] = kase.deadlines.find((deadline) => deadline.title === `${title} ${stamp}`)!.id;
        if (done) await page.request.patch(`${path}/${created[title]}`, { data: { done } });
      }
      await page.goto(`/dossiers/${data[0].id}?tab=deadlines`);
      for (const [title, done] of [["Undo à faire", false], ["Undo terminée", true]] as const) {
        const row = page.getByRole("listitem").filter({ hasText: `${title} ${stamp}` }).filter({ has: page.getByRole("checkbox") });
        await row.getByRole("button", { name: /^Supprimer/ }).click();
        await expect(page.getByText("Échéance supprimée").first()).toBeVisible();
        await expect(row).toHaveCount(0);
        expect(mine(await getJson<Case>(page, `/cases/${data[0].id}`)).some((found) => found.title.startsWith(title))).toBe(false);

        await page.getByRole("button", { name: "Annuler" }).first().click();
        await expect(row).toHaveCount(1);
        await expect(row.getByRole("checkbox")).toBeChecked({ checked: done });
        const back = mine(await getJson<Case>(page, `/cases/${data[0].id}`)).find((found) => found.title.startsWith(title));
        expect(back).toMatchObject({ dueDate: "2030-05-06", done });
        await expect(page.getByText("Échéance rétablie").first()).toBeVisible();
      }
    } finally {
      for (const { id } of mine(await getJson<Case>(page, `/cases/${data[0].id}`))) await page.request.delete(`${path}/${id}`);
    }
  });

  test("a tab's card doesn't repeat the tab's name", async ({ page }) => {
    const { data } = await getJson<Paginated<CaseListItem>>(page, "/cases?limit=1&sort=nextDeadline");
    for (const [tab, name] of [["deadlines", "Échéances"], ["events", "Agenda"], ["analysis", "Analyse IA"]]) {
      await page.goto(`/dossiers/${data[0].id}?tab=${tab}`);
      const panel = page.getByRole("tabpanel");
      await expect(panel.getByRole("button").first()).toBeVisible();
      await expect(panel.locator("[data-slot=card-title]").filter({ hasText: new RegExp(`^${name}`) })).toHaveCount(0);
    }
  });
});
