import { expect, test, type Page, type Route } from "@playwright/test";
import type { CaseListItem, DocumentListItem, DocumentView, Paginated } from "../src/lib/types";

/**
 * Batch 5 of the UX fixes (docs/06-ux-fixes.md): upload of several files, touch sizes, dashboard
 * loading. On the volume data, as the lawyer. Nothing is written: uploads are answered by the test.
 */

async function getJson<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`/api${path}`);
  expect(response.ok(), path).toBe(true);
  return (await response.json()) as T;
}

const pdf = (name: string, bytes = 2_000) => ({ name, mimeType: "application/pdf", buffer: Buffer.alloc(bytes, 1) });

/** The bodies of the uploads, each answered with a real document. `refuse`: the names answered with 400. */
async function fakeUploads(page: Page, refuse: string[] = []) {
  const { data } = await getJson<Paginated<DocumentListItem>>(page, "/documents?limit=1&status=READY");
  const document = await getJson<DocumentView>(page, `/documents/${data[0].id}`);
  const bodies: string[] = [];
  await page.route("**/api/documents", async (route: Route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataBuffer()?.toString("utf8") ?? "";
    bodies.push(body);
    if (refuse.some((name) => body.includes(`filename="${name}"`))) {
      return route.fulfill({
        status: 400,
        json: { statusCode: 400, message: "Ce fichier est protégé par un mot de passe" },
      });
    }
    return route.fulfill({ status: 201, json: { ...document, processingStatus: "UPLOADED" } });
  });
  return { document, bodies, refuse };
}

async function openCaseUpload(page: Page) {
  const { data } = await getJson<Paginated<CaseListItem>>(page, "/cases?limit=20");
  const kase = data.find(({ status }) => status !== "ARCHIVED")!;
  await page.goto(`/dossiers/${kase.id}?tab=documents`);
  await page.getByRole("button", { name: "Ajouter un document" }).click();
  return { kase, form: page.getByRole("dialog", { name: "Téléverser des documents" }) };
}

test.describe("upload", () => {
  test("several files at once: one refused by the server is named and can be sent again", async ({ page }) => {
    const uploads = await fakeUploads(page, ["protégé.pdf"]);
    const { kase, form } = await openCaseUpload(page);
    const files = form.getByRole("list", { name: "Fichiers à téléverser" }).getByRole("listitem");

    await form.locator("input[type=file]").setInputFiles([
      pdf("a.pdf"),
      pdf("protégé.pdf"),
      pdf("مذكرة.docx"),
      pdf("notes.txt"),
      pdf("lourd.pdf", 10 * 1024 * 1024 + 1),
    ]);
    await expect(files).toHaveCount(3);
    await expect(form.getByRole("alert")).toContainText("notes.txt : fichiers PDF ou DOCX uniquement");
    await expect(form.getByRole("alert")).toContainText("lourd.pdf : 10 Mo maximum");
    await expect(form.getByLabel("Titre")).toHaveCount(0);

    await form.getByRole("button", { name: "Téléverser 3 documents" }).click();
    await expect(files.nth(1)).toContainText("Ce fichier est protégé par un mot de passe");
    await expect(files.nth(0)).toContainText("Ajouté");
    await expect(files.nth(2)).toContainText("Ajouté");
    await expect(form.getByRole("alert")).toContainText("1 document n'a pas été ajouté. Les autres sont enregistrés.");
    expect(uploads.bodies).toHaveLength(3);
    for (const body of uploads.bodies) {
      expect(body).toContain(kase.id);
      expect(body).not.toContain('name="title"');
    }

    uploads.refuse.length = 0;
    await form.getByRole("button", { name: "Réessayer" }).click();
    await expect(page.getByText("3 documents ajoutés · analyse IA en cours")).toBeVisible();
    await expect(form).toHaveCount(0);
    expect(uploads.bodies).toHaveLength(4); // only the refused one again
  });

  test("the refused file can be taken off, and the case shows what was added", async ({ page }) => {
    await fakeUploads(page, ["b.pdf"]);
    const { form } = await openCaseUpload(page);
    await form.locator("input[type=file]").setInputFiles([pdf("a.pdf"), pdf("b.pdf")]);
    await form.getByRole("button", { name: "Téléverser 2 documents" }).click();
    await form.getByRole("button", { name: "Retirer b.pdf" }).click();
    const reloaded = page.waitForResponse((response) => /\/api\/documents\?.*case=/.test(response.url()));
    await form.getByRole("button", { name: "Terminer" }).click();
    await reloaded;
    await expect(form).toHaveCount(0);
  });

  test("a file dropped beside the form is added, and the page stays", async ({ page }) => {
    const { form } = await openCaseUpload(page);
    const url = page.url();
    const data = await page.evaluateHandle(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["texte"], "convocation_audience.pdf", { type: "application/pdf" }));
      return transfer;
    });
    await page.dispatchEvent("body", "dragover", { dataTransfer: data });
    await expect(form.getByText("Déposez les fichiers")).toBeVisible();
    const prevented = await page.evaluate((dataTransfer) => {
      const drop = new DragEvent("drop", { dataTransfer, bubbles: true, cancelable: true });
      document.body.dispatchEvent(drop);
      return drop.defaultPrevented; // otherwise the browser opens the file
    }, data);
    expect(prevented).toBe(true);
    await expect(form.getByRole("listitem")).toContainText("convocation_audience");
    expect(page.url()).toBe(url);

    // The title follows the file until someone types one.
    await expect(form.getByLabel("Titre")).toHaveValue("convocation audience");
    await form.getByRole("button", { name: /^Retirer/ }).click();
    await expect(form.getByLabel("Titre")).toHaveValue("");
    await form.getByLabel("Titre").fill("Mon titre");
    await form.locator("input[type=file]").setInputFiles(pdf("autre.pdf"));
    await expect(form.getByLabel("Titre")).toHaveValue("Mon titre");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog", { name: "Abandonner la saisie ?" })).toBeVisible();
  });

  test("without a file it says so; one file keeps its title and opens the document", async ({ page }) => {
    const { document, bodies } = await fakeUploads(page);
    await page.goto("/documents");
    await page.getByRole("main").getByRole("button", { name: "Téléverser" }).click();
    const form = page.getByRole("dialog", { name: "Téléverser des documents" });
    await form.getByRole("button", { name: "Téléverser" }).click();
    await expect(form.getByText("Choisissez un fichier")).toBeVisible();
    await expect(form.getByText("Choisissez un dossier")).toBeVisible();
    expect(bodies).toHaveLength(0);

    await form.locator("input[type=file]").setInputFiles(pdf("bail_commercial.pdf"));
    await form.getByLabel("Dossier *").click();
    await page.getByRole("option", { disabled: false }).first().click();
    await form.getByRole("button", { name: "Téléverser" }).click();
    await expect(page).toHaveURL(new RegExp(`/documents/${document.id}`));
    expect(bodies[0]).toContain("bail commercial");
  });
});

test.describe("dashboard", () => {
  test("asks for its data without waiting for the user, once", async ({ page }) => {
    let requests = 0;
    page.on("request", (request) => {
      if (request.url().includes("/api/dashboard")) requests += 1;
    });
    let answerUser = () => {};
    const held = new Promise<void>((resolve) => (answerUser = resolve));
    await page.route("**/api/auth/me", async (route) => {
      await held;
      await route.continue();
    });
    const early = page.waitForRequest((request) => request.url().includes("/api/dashboard?period=90d"));
    await page.goto("/tableau-de-bord?period=90d");
    await early;
    answerUser();
    await expect(page.getByText("Dossiers actifs")).toBeVisible();
    expect(requests).toBe(1);

    await page.getByRole("button", { name: "12 mois" }).click();
    await expect(page.getByText("Nouveaux dossiers par mois")).toBeVisible();
    expect(requests).toBe(2);
  });

  test("asks again when that early request failed", async ({ page }) => {
    let requests = 0;
    await page.route("**/api/dashboard?*", (route) => {
      requests += 1;
      return requests === 1 ? route.fulfill({ status: 503, body: "" }) : route.continue();
    });
    await page.route("**/api/auth/me", async (route) => {
      await expect.poll(() => requests).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.continue();
    });
    await page.goto("/tableau-de-bord");
    await expect(page.getByText("Dossiers actifs")).toBeVisible();
    await expect(page.getByRole("button", { name: "Réessayer" })).toHaveCount(0);
  });

  test("draws a chart when it comes on screen", async ({ page }) => {
    await page.goto("/tableau-de-bord");
    const last = page.getByRole("img", { name: /^Dossiers en cours par type/ });
    await expect(last).toBeAttached();
    await expect(last.locator("svg")).toHaveCount(0);
    const height = (await last.boundingBox())!.height;
    await last.scrollIntoViewIfNeeded();
    await expect(last.locator("svg").first()).toBeVisible();
    expect(Math.abs((await last.boundingBox())!.height - height)).toBeLessThanOrEqual(1); // nothing moves
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const url of ["/tableau-de-bord", "/dossiers", "/documents", "/clients", "/calendrier", "/assistant"]) {
    test(`${url}: every button and field is at least 40 px high`, async ({ page }) => {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("button, input, [role=combobox], [role=checkbox]")].flatMap((element) => {
          const { width, height } = element.getBoundingClientRect();
          // Not drawn, or the hidden twin of a component.
          if (width < 2 || height < 2 || element.closest("[aria-hidden=true]")) return [];
          const area = getComputedStyle(element, "::after"); // `touch-link`, checkbox
          const touch = area.position === "absolute" ? Math.max(height, parseFloat(area.height) || 0) : height;
          return touch >= 39.5 ? [] : [`${element.getAttribute("aria-label") ?? element.textContent} ${touch}`];
        }),
      );
      expect(small).toEqual([]);
    });
  }
});
