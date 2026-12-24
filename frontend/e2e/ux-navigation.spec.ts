import { expect, test, type Page } from "@playwright/test";
import { authFile, type E2eAccount } from "./accounts";

/**
 * Batch 2 of the UX fixes (docs/06-ux-fixes.md): the top bar, the lists, the assistant's modes. On
 * the volume data, as the lawyer. Nothing is written: changes and AI calls are answered by the test.
 */

const PAGES = ["/tableau-de-bord", "/clients", "/dossiers", "/documents", "/calendrier", "/assistant"];
const palette = (page: Page) => page.getByRole("dialog", { name: "Rechercher ou aller à" });
const paletteField = (page: Page) => palette(page).getByPlaceholder("Client, dossier, document, page…");
const firstRow = (page: Page) => page.locator("tbody a").first();

async function getJson<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`/api${path}`);
  expect(response.ok(), path).toBe(true);
  return (await response.json()) as T;
}

async function as(page: Page, account: E2eAccount): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await page.context().browser()!.newContext({ storageState: authFile(account) });
  return { page: await context.newPage(), close: () => context.close() };
}

test.describe("top bar", () => {
  test("every page has one title, the search field and « Nouveau »", async ({ page }) => {
    const { data } = await getJson<{ data: { id: string }[] }>(page, "/cases?limit=1");
    for (const url of [...PAGES, `/dossiers/${data[0].id}`, "/dossiers/000000000000000000000000"]) {
      await page.goto(url);
      await expect(page.locator("h1"), url).toHaveCount(1);
      await expect(page.getByRole("banner").getByRole("button", { name: "Rechercher ou aller à" })).toBeVisible();
      await expect(page.getByRole("banner").getByRole("button", { name: "Nouveau", exact: true })).toBeVisible();
      await expect(page.getByRole("banner").getByRole("heading")).toHaveCount(0);
    }
  });

  test("Tab first reaches « Aller au contenu », which skips the menu", async ({ page }) => {
    await page.goto("/dossiers?type=CIVIL");
    await expect(firstRow(page)).toBeVisible();
    await page.keyboard.press("Tab");
    const link = page.getByRole("link", { name: "Aller au contenu" });
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("main").getByRole("button", { name: "Nouveau dossier" })).toBeFocused();
    await expect(page).toHaveURL(/\/dossiers\?type=CIVIL$/);
  });

  test("« Nouveau » opens a form, not the case's for an assistant", async ({ page }) => {
    await page.goto("/documents");
    await page.getByRole("banner").getByRole("button", { name: "Nouveau", exact: true }).click();
    await page.getByRole("menuitem", { name: "Dossier" }).click();
    await expect(page.getByRole("dialog", { name: "Nouveau dossier" })).toBeVisible();
    await expect(page.getByRole("dialog").getByLabel("Intitulé *")).toBeEditable();

    const assistant = await as(page, "assistant");
    await assistant.page.goto("/documents");
    await assistant.page.getByRole("banner").getByRole("button", { name: "Nouveau", exact: true }).click();
    await expect(assistant.page.getByRole("menuitem")).toHaveText(["Client", "Événement", "Document"]);
    await assistant.close();
  });

  test("the calendar shows an event added with « Nouveau »", async ({ page }) => {
    let created = false;
    await page.route("**/api/events", (route) => {
      created = true;
      return route.fulfill({ status: 201, json: { id: "1", title: "Essai", start: new Date().toISOString() } });
    });
    await page.goto("/calendrier");
    await expect(page.getByLabel("Chargement")).toHaveCount(0);
    await page.getByRole("banner").getByRole("button", { name: "Nouveau", exact: true }).click();
    await page.getByRole("menuitem", { name: "Événement" }).click();
    const dialog = page.getByRole("dialog", { name: "Nouvel événement" });
    await dialog.getByLabel("Type *").click();
    await page.getByRole("option", { name: "Rendez-vous" }).click();
    await dialog.getByLabel("Intitulé *").fill("Essai");
    const reloaded = page.waitForRequest((request) => request.method() === "GET" && request.url().includes("/api/events?from="));
    await dialog.getByRole("button", { name: "Ajouter le rendez-vous" }).click();
    await reloaded;
    expect(created).toBe(true);
  });
});

test.describe("command palette", () => {
  test("finds a case, a client and a document by their words, and opens the one chosen", async ({ page }) => {
    const { data: cases } = await getJson<{ data: { id: string; reference: string }[] }>(page, "/cases?limit=1");
    await page.goto("/calendrier");
    await expect(page.getByRole("heading", { name: "Calendrier" })).toBeVisible();
    await page.keyboard.press("Control+k");
    await paletteField(page).fill(cases[0].reference);
    const option = palette(page).getByRole("option", { name: cases[0].reference }).first();
    await expect(option).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/dossiers/${cases[0].id}$`));
    await expect(palette(page)).toHaveCount(0);

    const { data: clients } = await getJson<{ data: { id: string; displayName: string }[] }>(page, "/clients?limit=1");
    await page.keyboard.press("Control+k");
    await expect(paletteField(page)).toHaveValue("");
    await paletteField(page).fill(clients[0].displayName);
    await palette(page).getByRole("group", { name: "Clients" }).getByRole("option").first().click();
    await expect(page).toHaveURL(new RegExp(`/clients/${clients[0].id}$`));

    // More results than shown: the whole list, with the same words.
    const { total } = await getJson<{ total: number }>(page, "/documents?q=tribunal");
    expect(total).toBeGreaterThan(5);
    await page.keyboard.press("Control+k");
    await paletteField(page).fill("tribunal");
    await palette(page).getByRole("option", { name: `Voir les ${total} documents` }).click();
    await expect(page).toHaveURL(/\/documents\?q=tribunal$/);
    await expect(page.getByLabel("Rechercher dans les documents")).toHaveValue("tribunal");
    await expect(page.getByText(`${total} documents`, { exact: true })).toBeVisible();
  });

  test("Enter never opens a row of the previous words", async ({ page }) => {
    await page.goto("/clients");
    await expect(firstRow(page)).toBeVisible();
    await page.keyboard.press("Control+k");
    await paletteField(page).fill("dos-");
    await expect(palette(page).getByRole("group", { name: "Dossiers" }).getByRole("option").first()).toBeEnabled();
    await page.route("**/api/cases?*", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      await route.continue();
    });
    await paletteField(page).fill("dos-9999-zzz");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    await expect(palette(page)).toBeVisible();
    await expect(page).toHaveURL(/\/clients$/);
    await expect(palette(page).getByText("Aucun résultat.")).toBeVisible();
  });

  test("goes to a page, opens a form, and stays away from an open form", async ({ page }) => {
    await page.goto("/clients");
    await expect(firstRow(page)).toBeVisible();
    await page.keyboard.press("Control+k");
    await expect(palette(page).getByRole("option", { name: "Utilisateurs" })).toHaveCount(0);
    await paletteField(page).fill("audiences"); // another word for the calendar
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/calendrier$/);

    await page.keyboard.press("Control+k");
    await paletteField(page).fill("evenement"); // without its accents
    await page.keyboard.press("Enter");
    const form = page.getByRole("dialog", { name: "Nouvel événement" });
    await expect(form).toBeVisible();
    await form.getByLabel("Intitulé *").fill("Ne pas perdre");
    await page.keyboard.press("Control+k");
    await expect(palette(page)).toHaveCount(0);
    await expect(form.getByLabel("Intitulé *")).toHaveValue("Ne pas perdre");
  });

  test("says when the search failed", async ({ page }) => {
    await page.goto("/clients");
    await expect(firstRow(page)).toBeVisible();
    await page.route("**/api/documents?*", (route) => route.fulfill({ status: 500, body: "" }));
    await page.keyboard.press("Control+k");
    await paletteField(page).fill("tribunal");
    await expect(palette(page).getByText("La recherche n'a pas abouti.")).toBeVisible();
  });
});

test.describe("lists", () => {
  test("words, order, filters and page are in the URL and survive a reload and « back »", async ({ page }) => {
    await page.goto("/dossiers?status=ALL");
    await expect(firstRow(page)).toBeVisible();
    const { total } = await getJson<{ total: number }>(page, "/cases?status=ALL&limit=1");
    await expect(page.getByText(`${total} dossiers`, { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Intitulé", exact: true }).click();
    await expect(page.getByRole("columnheader", { name: "Intitulé" })).toHaveAttribute("aria-sort", "ascending");
    await page.getByRole("button", { name: "Suivant" }).click();
    await expect(page).toHaveURL("/dossiers?status=ALL&sort=title&page=2");
    const expected = await getJson<{ data: { title: string }[] }>(page, "/cases?status=ALL&sort=title&page=2&limit=20");
    const title = page.locator("tbody tr").first().locator("a");
    await expect(title).toContainText(expected.data[0].title);

    await page.reload();
    await expect(page.getByText("Page 2 sur")).toBeVisible();
    await expect(title).toContainText(expected.data[0].title);
    await title.click();
    await expect(page).toHaveURL(/\/dossiers\/[0-9a-f]{24}$/);
    await page.goBack();
    await expect(page).toHaveURL("/dossiers?status=ALL&sort=title&page=2");
    await expect(title).toContainText(expected.data[0].title);

    // Other words or another filter: page 1 again, same order.
    await page.getByLabel("Rechercher un dossier").pressSequentially("dos- 2026", { delay: 40 });
    await expect(page).toHaveURL("/dossiers?status=ALL&sort=title&q=dos-+2026");
    await expect(page.getByLabel("Rechercher un dossier")).toHaveValue("dos- 2026");
    await page.getByRole("link", { name: "Dossiers", exact: true }).first().click();
    await expect(page).toHaveURL("/dossiers");
    await expect(page.getByLabel("Rechercher un dossier")).toHaveValue("");
  });

  test("a third click on a column gives the usual order again; a page that no longer exists gives the last one", async ({ page }) => {
    await page.goto("/documents");
    const added = page.getByRole("columnheader", { name: "Ajouté le" });
    await expect(added).toHaveAttribute("aria-sort", "descending");
    await added.getByRole("button").click();
    await expect(page).toHaveURL("/documents?sort=createdAt");
    await expect(added).toHaveAttribute("aria-sort", "ascending");
    await added.getByRole("button").click();
    await expect(page).toHaveURL("/documents");

    await page.goto("/documents?page=999&sort=wrong");
    await expect(page.getByText(/^Page (\d+) sur \1$/)).toBeVisible();
    await expect(firstRow(page)).toBeVisible();
  });

  test("on a phone, the order is in a menu", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/dossiers");
    await expect(firstRow(page)).toBeVisible();
    await page.getByRole("combobox", { name: "Trier la liste" }).click();
    await page.getByRole("option", { name: "Échéance la plus proche" }).click();
    await expect(page).toHaveURL("/dossiers?sort=nextDeadline");
    await expect(page.getByRole("checkbox")).toHaveCount(0);
  });

  for (const [url, button] of [
    ["/clients", "Nouveau client"],
    ["/dossiers", "Nouveau dossier"],
    ["/documents", "Téléverser"],
    ["/calendrier", "Nouvel événement"],
  ] as const) {
    test(`${url}: « ${button} » is top right at every width`, async ({ page }) => {
      await page.goto(url);
      for (const width of [1440, 1024, 768, 375]) {
        await page.setViewportSize({ width, height: 900 });
        const action = page.getByRole("main").getByRole("button", { name: button });
        await expect(action).toBeVisible();
        const { right, title } = await action.evaluate((element) => {
          const main = document.querySelector("main")!;
          const inner = main.getBoundingClientRect().right - parseFloat(getComputedStyle(main).paddingRight);
          const [a, b] = [element.getBoundingClientRect(), main.querySelector("h1")!.getBoundingClientRect()];
          return { right: Math.round(inner - a.right), title: Math.round(a.top + a.height / 2 - (b.top + b.height / 2)) };
        });
        expect(Math.abs(right), `from the right edge at ${width} px`).toBeLessThanOrEqual(1);
        expect(Math.abs(title), `from the title's line at ${width} px`).toBeLessThanOrEqual(3);
      }
    });
  }
});

test.describe("actions on several rows", () => {
  test("changes the status of the ticked cases, names what was refused, and can be undone", async ({ page }) => {
    const calls: { id: string; status: string }[] = [];
    let refused = "";
    await page.route("**/api/cases/*/status", async (route) => {
      const id = new URL(route.request().url()).pathname.split("/")[3];
      calls.push({ id, status: (route.request().postDataJSON() as { status: string }).status });
      if (id === refused) return route.fulfill({ status: 409, json: { statusCode: 409, message: "Le dossier vient d’être modifié." } });
      return route.fulfill({ json: {} });
    });
    await page.goto("/dossiers?status=OPEN");
    await expect(firstRow(page)).toBeVisible();
    const { data } = await getJson<{ data: { id: string; reference: string }[] }>(page, "/cases?status=OPEN&limit=20");
    refused = data[2].id;

    for (const { reference } of data.slice(0, 3)) await page.getByRole("checkbox", { name: `Sélectionner ${reference}` }).click();
    await expect(page).toHaveURL("/dossiers?status=OPEN"); // ticking doesn't open the case
    await expect(page.getByText("3 dossiers sélectionnés")).toBeVisible();
    await page.getByRole("button", { name: "Changer le statut" }).click();
    await page.getByRole("menuitem", { name: "En cours" }).click();
    await expect(page.getByText("2 dossiers modifiés : en cours")).toBeVisible();
    await expect(page.getByText(`1 élément non modifié. ${data[2].reference} : Le dossier vient d’être modifié.`)).toBeVisible();
    expect(calls.map(({ status }) => status)).toEqual(["IN_PROGRESS", "IN_PROGRESS", "IN_PROGRESS"]);
    await expect(page.getByText("sélectionnés")).toHaveCount(0);

    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(page.getByText("Modification annulée")).toBeVisible();
    expect(calls.slice(3).map(({ id, status }) => `${id} ${status}`).sort()).toEqual(
      [`${data[0].id} OPEN`, `${data[1].id} OPEN`].sort(),
    );
  });

  test("archives the whole page after a question; another page unticks everything", async ({ page }) => {
    const archived: string[] = [];
    await page.route("**/api/clients/*/archive", async (route) => {
      archived.push(new URL(route.request().url()).pathname.split("/")[3]);
      return route.fulfill({ json: {} });
    });
    await page.goto("/clients");
    await expect(firstRow(page)).toBeVisible();
    const all = page.getByRole("checkbox", { name: "Tout sélectionner sur cette page" });
    await all.click();
    await expect(page.getByText("20 clients sélectionnés")).toBeVisible();
    await page.getByRole("button", { name: "Suivant" }).click();
    await expect(page.getByText("Page 2 sur")).toBeVisible();
    await expect(page.getByText("sélectionnés")).toHaveCount(0);
    await page.getByRole("button", { name: "Précédent" }).click();
    await expect(page.getByText("Page 1 sur")).toBeVisible();
    await expect(all).not.toBeChecked();

    await all.click();
    await page.getByRole("button", { name: "Archiver" }).click();
    expect(archived).toHaveLength(0);
    await page.getByRole("alertdialog").getByRole("button", { name: "Archiver" }).click();
    await expect(page.getByText("20 clients archivés")).toBeVisible();
    expect(new Set(archived).size).toBe(20);
  });

  test("an assistant can't tick cases", async ({ page }) => {
    const assistant = await as(page, "assistant");
    await assistant.page.goto("/dossiers");
    await expect(firstRow(assistant.page)).toBeVisible();
    await expect(assistant.page.getByRole("checkbox")).toHaveCount(0);
    await assistant.close();
  });
});

test.describe("assistant", () => {
  const conversation = { id: "0123456789abcdef01234567", title: "Loyer", case: null, caseLost: false, updatedAt: new Date().toISOString() };

  test("old search links open « Passages », and a passage search can become a question", async ({ page }) => {
    const asked: unknown[] = [];
    await page.route("**/api/search/semantic", (route) =>
      route.fulfill({
        json: {
          results: [
            {
              document: { id: "a".repeat(24), title: "Bail commercial", fileType: "PDF" },
              case: null,
              client: null,
              score: 0.8,
              excerpts: [{ chunkIndex: 0, text: "Le loyer mensuel est de 15 000 DH.", focus: null, matches: [] }],
            },
          ],
          weakMatch: false,
          pendingCount: 0,
        },
      }),
    );
    await page.route("**/api/assistant/chat", (route) => {
      asked.push(route.request().postDataJSON());
      return route.fulfill({
        json: {
          conversation,
          exchange: { id: "1", question: "Montant du loyer", answer: "15 000 DH par mois.", sources: [], hidden: false, askedAt: conversation.updatedAt },
          pendingCount: 0,
        },
      });
    });

    await page.goto("/recherche");
    await expect(page).toHaveURL(/\/assistant\?mode=passages$/);
    await expect(page.getByRole("navigation", { name: "Navigation principale" }).getByText("Recherche")).toHaveCount(0);
    await page.getByLabel("Passages à retrouver").fill("Montant du loyer");
    await page.getByRole("button", { name: "Rechercher", exact: true }).click();
    await expect(page.getByText("Le loyer mensuel est de 15 000 DH.")).toBeVisible();
    await expect(page).toHaveURL(/\/assistant\?mode=passages$/); // the words stay out of the URL

    // Switching loses nothing, on either side.
    await page.getByRole("button", { name: "Réponse", exact: true }).click();
    await page.getByLabel("Question").fill("Brouillon");
    await page.getByRole("button", { name: "Passages", exact: true }).click();
    await expect(page.getByText("Le loyer mensuel est de 15 000 DH.")).toBeVisible();
    await page.getByRole("button", { name: "Réponse", exact: true }).click();
    await expect(page.getByLabel("Question")).toHaveValue("Brouillon");
    await page.getByRole("button", { name: "Passages", exact: true }).click();

    await page.getByRole("button", { name: "Demander une réponse à l'assistant" }).click();
    await expect(page.getByText("15 000 DH par mois.")).toBeVisible();
    await expect(page).toHaveURL(`/assistant?c=${conversation.id}`);
    expect(asked).toEqual([{ question: "Montant du loyer" }]);
  });

  test("the question box stays on screen", async ({ page }) => {
    await page.goto("/assistant");
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      [375, 812],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(page.getByLabel("Question")).toBeInViewport({ ratio: 1 });
    }
  });
});

test("an expired session says so on the login page and keeps the page to go back to", async ({ page }) => {
  await page.goto("/dossiers");
  await expect(firstRow(page)).toBeVisible();
  // Not the real sign-out: only this browser forgets its cookie.
  await page.route("**/api/auth/logout", (route) =>
    route.fulfill({ status: 204, headers: { "set-cookie": "mizan_token=; Path=/; Max-Age=0" } }),
  );
  await page.route("**/api/cases?*", (route) => route.fulfill({ status: 401, json: { statusCode: 401, message: "Unauthorized" } }));
  await page.getByRole("combobox", { name: "Filtrer par statut" }).click();
  await page.getByRole("option", { name: "Tous les dossiers" }).click();
  await expect(page).toHaveURL(/\/login\?session=expired&next=%2Fdossiers%3Fstatus%3DALL$/);
  await expect(page.getByText("Votre session a expiré.")).toBeVisible();

  await page.goto("/calendrier");
  await expect(page.getByText("Connectez-vous pour ouvrir cette page.")).toBeVisible();
  await page.goto("/login");
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByText(/session a expiré|Connectez-vous pour/)).toHaveCount(0);
});

test("after signing in, a crafted link can't lead to another site", async ({ page, context, baseURL }) => {
  const cookies = await context.cookies();
  // The test answers the sign-in itself: the real one allows 5 a minute per account.
  await page.route("**/api/auth/login", async (route) => {
    await context.addCookies(cookies);
    await route.fulfill({ json: {} });
  });
  for (const [next, expected] of [
    ["/\\other.example/a", "/tableau-de-bord"],
    ["/\t/other.example/a", "/tableau-de-bord"],
    ["//other.example/a", "/tableau-de-bord"],
    ["/.//other.example/a", "/tableau-de-bord"],
    ["https://other.example/a", "/tableau-de-bord"],
    ["/dossiers?status=ALL", "/dossiers?status=ALL"],
  ]) {
    // Leave the app first: a dashboard still loading without its cookie would go to /login by itself.
    await page.goto("about:blank");
    await context.clearCookies();
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await page.getByLabel("Email").fill("test@mizan.test");
    await page.getByLabel("Mot de passe", { exact: true }).fill("not-a-real-one");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page, next).toHaveURL(`${baseURL}${expected}`);
  }
});
