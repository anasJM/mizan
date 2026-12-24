import { expect, test, type Page } from "@playwright/test";
import type { Case, CaseListItem, CaseOverview, ChatResponse, DocumentListItem, DocumentView, Exchange, Paginated } from "../src/lib/types";
import { authFile } from "./accounts";

/**
 * Batch 3 of the UX fixes (docs/06-ux-fixes.md): the case page, the document page, the passages and
 * the assistant. On the volume data, as the lawyer. Nothing is written: changes, files and AI calls
 * are answered by the test (core-flows.spec.ts does the real ones).
 */

async function getJson<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`/api${path}`);
  expect(response.ok(), path).toBe(true);
  return (await response.json()) as T;
}

/** An ongoing case with documents and something to do. */
async function busyCase(page: Page): Promise<{ kase: Case; overview: CaseOverview }> {
  const { data } = await getJson<Paginated<CaseListItem>>(page, "/cases?limit=30&status=ACTIVE").catch(() =>
    getJson<Paginated<CaseListItem>>(page, "/cases?limit=30"),
  );
  let best: { kase: Case; overview: CaseOverview } | null = null;
  for (const { id, nextDeadline, status } of data) {
    if (!nextDeadline || status === "ARCHIVED") continue;
    const overview = await getJson<CaseOverview>(page, `/cases/${id}/overview`);
    best = { kase: await getJson<Case>(page, `/cases/${id}`), overview };
    if (overview.counts.documents > 0 && overview.nextHearing) return best;
  }
  if (!best) throw new Error("No case with a deadline: run `npm run seed:volume` in backend/");
  return best;
}

async function anyDocument(page: Page): Promise<DocumentView> {
  const { data } = await getJson<Paginated<DocumentListItem>>(page, "/documents?limit=1&status=READY");
  return getJson<DocumentView>(page, `/documents/${data[0].id}`);
}

/** The document page, with this document in place of the real one. */
async function openDocument(page: Page, document: DocumentView, query = "") {
  await page.route(`**/api/documents/${document.id}`, (route) => route.fulfill({ json: document }));
  await page.goto(`/documents/${document.id}${query}`);
}

const tab = (page: Page, name: RegExp) => page.getByRole("tab", { name });
const facts = (page: Page, label: string) => page.locator("dl").first().locator("div", { hasText: label });

test.describe("case page", () => {
  test("shows the same facts and counts on every tab", async ({ page }) => {
    const { kase, overview } = await busyCase(page);
    const todo = kase.deadlines.filter(({ done }) => !done);
    await page.goto(`/dossiers/${kase.id}`);
    for (const name of [/^Aperçu/, /^Documents/, /^Échéances/, /^Agenda/, /^Analyse IA/]) {
      await tab(page, name).click();
      await expect(facts(page, "Prochaine échéance")).toContainText(todo[0].title);
      await expect(facts(page, "Prochaine audience")).toContainText(overview.nextHearing ? " à " : "Aucune prévue");
      if (overview.nextHearing && kase.court) await expect(facts(page, "Prochaine audience")).toContainText(kase.court);
      await expect(facts(page, "Équipe")).toContainText(kase.assignedLawyers[0].name);
      await expect(facts(page, "Dernière activité")).not.toContainText("Indisponible");
    }
    await expect(tab(page, /^Documents/)).toHaveText(`Documents${overview.counts.documents}`);
    await expect(tab(page, /^Échéances/)).toContainText(`${todo.length} à faire`);
    await expect(tab(page, /^Agenda/)).toContainText(`${overview.counts.upcomingEvents} à venir`);

    // The status is in the menu, not in a badge too.
    await expect(page.getByLabel("Changer le statut du dossier")).toBeVisible();
    const status = await page.getByLabel("Changer le statut du dossier").innerText();
    await expect(page.getByRole("main").getByText(status, { exact: true })).toHaveCount(1);

    await facts(page, "Prochaine échéance").getByRole("button").click();
    await expect(tab(page, /^Échéances/)).toHaveAttribute("aria-selected", "true");
  });

  test("adds a deadline from any tab, and the header follows", async ({ page }) => {
    const { kase } = await busyCase(page);
    const added = { id: "0", title: "Essai du test", dueDate: "2020-01-02", done: false };
    await page.route(`**/api/cases/${kase.id}/deadlines`, (route) =>
      route.fulfill({ status: 201, json: { ...kase, deadlines: [added, ...kase.deadlines] } }),
    );
    await page.goto(`/dossiers/${kase.id}?tab=analysis`);
    await page.getByRole("button", { name: "Nouvelle échéance" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").first().fill(added.title);
    await dialog.locator("input[type=date]").fill("2027-01-02");
    await dialog.locator("button[type=submit]").click();
    await expect(facts(page, "Prochaine échéance")).toContainText(added.title);
    await expect(tab(page, /^Échéances/)).toContainText("en retard");
    await expect(tab(page, /^Analyse IA/)).toHaveAttribute("aria-selected", "true");
  });

  test("plans a hearing in this case, with the type already chosen", async ({ page }) => {
    const { kase } = await busyCase(page);
    await page.goto(`/dossiers/${kase.id}`);
    await page.getByRole("button", { name: "Planifier une audience" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Type *")).toHaveText("Audience");
    await expect(dialog).toContainText(kase.reference);
  });

  test("an archived case offers nothing to add", async ({ page }) => {
    const { kase } = await busyCase(page);
    await page.route(`**/api/cases/${kase.id}`, (route) => route.fulfill({ json: { ...kase, status: "ARCHIVED" } }));
    await page.goto(`/dossiers/${kase.id}`);
    await expect(page.getByText("Ce dossier est archivé")).toBeVisible();
    await expect(page.getByRole("group", { name: "Ajouter au dossier" })).toHaveCount(0);
    await expect(page.getByText("Archivé", { exact: true })).toBeVisible();
  });

  test("still shows the case when the rest can't be loaded, then tries again", async ({ page }) => {
    const { kase } = await busyCase(page);
    let fail = true;
    await page.route(`**/api/cases/${kase.id}/overview`, (route) =>
      fail ? route.fulfill({ status: 500, body: "" }) : route.continue(),
    );
    await page.goto(`/dossiers/${kase.id}`);
    await expect(facts(page, "Prochaine audience")).toContainText("Indisponible");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(kase.title);
    fail = false;
    await page.getByRole("button", { name: "Réessayer" }).first().click();
    await expect(facts(page, "Prochaine audience")).not.toContainText("Indisponible");
  });

  test("on a phone, the tab bar shows that it continues", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { kase } = await busyCase(page);
    await page.goto(`/dossiers/${kase.id}`);
    const bar = page.getByRole("tablist");
    await expect(bar).toHaveAttribute("data-more-end", "");
    await expect(bar).not.toHaveAttribute("data-more-start", "");
    // The counts arrive after the page, and make the tabs before the open one wider.
    await page.route("**/api/cases/*/overview", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.goto(`/dossiers/${kase.id}?tab=analysis`);
    await expect(tab(page, /^Agenda/)).toContainText("à venir");
    await expect(tab(page, /^Analyse IA/)).toBeInViewport({ ratio: 1 });
    await expect(bar).toHaveAttribute("data-more-start", "");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
});

test.describe("document page", () => {
  test("the analysis is next to the document, and before it on a phone", async ({ page }) => {
    const document = await anyDocument(page);
    await page.route("**/api/documents/*/preview", (route) => route.fulfill({ json: { html: "<p>Page</p>" } }));
    await openDocument(page, { ...document, fileType: "DOCX" });
    const top = async (text: string) =>
      (await page.locator("[data-slot=card]", { has: page.getByText(text, { exact: true }) }).first().boundingBox())!;
    await expect(page.locator("iframe")).toBeVisible();
    const [file, analysis] = [await top("Document"), await top("Analyse IA")];
    expect(analysis.x).toBeGreaterThan(file.x + file.width);
    expect(Math.abs(analysis.y - file.y)).toBeLessThan(2);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => (await top("Analyse IA")).y < (await top("Document")).y).toBe(true);
    expect((await top("Informations")).y).toBeGreaterThan((await top("Document")).y);
  });

  test("a Word file can run nothing and load nothing", async ({ page }) => {
    // The browser announces a request before its policy refuses it: what counts is why it failed.
    const refused: (string | undefined)[] = [];
    page.on("requestfailed", (request) => {
      if (request.url().includes("example.invalid")) refused.push(request.failure()?.errorText);
    });
    const document = await anyDocument(page);
    await page.route("**/api/documents/*/preview", (route) =>
      route.fulfill({
        json: {
          html: `<p>Contenu du fichier</p><img src="https://example.invalid/pixel.png" onerror="parent.document.title='PIRATE'"><script>parent.document.title='PIRATE'</script>`,
        },
      }),
    );
    await openDocument(page, { ...document, fileType: "DOCX" });
    await expect(page.locator("iframe")).toHaveAttribute("sandbox", "");
    await expect(page.frameLocator("iframe").getByText("Contenu du fichier")).toBeVisible();
    await expect(page).not.toHaveTitle(/PIRATE/);
    await expect.poll(() => refused).toEqual(["csp"]);
  });

  test("a file that can't be read says so, and can be tried again", async ({ page }) => {
    const document = await anyDocument(page);
    let fail = true;
    await page.route("**/api/documents/*/preview", (route) =>
      fail ? route.fulfill({ status: 503, body: "" }) : route.fulfill({ json: { html: "<p>Page</p>" } }),
    );
    await openDocument(page, { ...document, fileType: "DOCX" });
    await expect(page.getByText("Serveur indisponible")).toBeVisible();
    fail = false;
    await page.getByRole("button", { name: "Réessayer" }).click();
    await expect(page.frameLocator("iframe").getByText("Page")).toBeVisible();
  });

  test("a citation opens the text at its passage", async ({ page }) => {
    const document = await anyDocument(page);
    const before = "Une ligne avant le passage.\n".repeat(200);
    const text = `${before}Le loyer est de 15 000 DH.\nLa suite.`;
    await page.route("**/api/documents/*/text?passage=3", (route) =>
      route.fulfill({ json: { text, passage: { start: before.length, end: before.length + 26 } } }),
    );
    await page.route("**/api/documents/*/text?passage=9", (route) => route.fulfill({ json: { text, passage: null } }));
    await openDocument(page, { ...document, textLength: text.length }, "?passage=3");
    await expect(page.locator("mark")).toHaveText("Le loyer est de 15 000 DH.");
    await expect(page.locator("mark")).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("Passage 4 surligné")).toBeVisible();
    await page.goto(`/documents/${document.id}?passage=9`);
    await expect(page.getByText("Ce passage n'a pas été retrouvé dans le texte.")).toBeVisible();
  });

  test("an Arabic summary can be read and copied in French", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const document = await anyDocument(page);
    const analysis = { ...document.analysis!, language: "ar" as const, summary: "ملخص الوثيقة", keyPoints: ["نقطة"], french: null };
    let calls = 0;
    await page.route("**/api/documents/*/french-summary", (route) => {
      calls += 1;
      return route.fulfill({ json: { summary: "Le résumé traduit", keyPoints: ["Un point"] } });
    });
    await openDocument(page, { ...document, analysis });
    await expect(page.getByText("ملخص الوثيقة")).toHaveAttribute("dir", "rtl");
    await page.getByRole("button", { name: "Résumé en français" }).click();
    await expect(page.getByText("Le résumé traduit")).toHaveAttribute("dir", "auto");
    await page.getByRole("button", { name: "Copier le résumé" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Le résumé traduit");
    await page.getByRole("button", { name: "Voir l'original" }).click();
    await expect(page.getByText("ملخص الوثيقة")).toBeVisible();
    await page.getByRole("button", { name: "Résumé en français" }).click();
    await expect(page.getByText("Un point")).toBeVisible();
    expect(calls).toBe(1);
    await expect(page.getByText("Généré par IA, à vérifier")).toHaveCount(1);
  });
});

test("passages show the sentence that answers, and open the document there", async ({ page }) => {
  const document = await anyDocument(page);
  const text = `EN-TÊTE DU TRIBUNAL\n${"Mentions. ".repeat(40)}\nL'audience aura lieu le 21 janvier 2027.\nFin.`;
  const at = (part: string) => ({ start: text.indexOf(part), end: text.indexOf(part) + part.length });
  await page.route("**/api/search/semantic", (route) =>
    route.fulfill({
      json: {
        results: [
          {
            document: { id: document.id, title: document.title, fileType: "PDF" },
            case: null,
            client: null,
            score: 0.7,
            excerpts: [
              {
                chunkIndex: 2,
                text,
                score: 0.7,
                focus: at("L'audience aura lieu le 21 janvier 2027."),
                matches: [at("audience"), at("21 janvier 2027")],
              },
            ],
          },
        ],
        weakMatch: false,
        pendingCount: 0,
      },
    }),
  );
  await page.goto("/assistant?mode=passages");
  await page.getByLabel("Passages à retrouver").fill("Quelle est la date de l'audience ?");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await expect(page.getByText("… L'audience aura lieu le 21 janvier 2027. …")).toBeVisible();
  await expect(page.locator("mark")).toHaveText(["audience", "21 janvier 2027"]);
  await expect(page.getByText("EN-TÊTE DU TRIBUNAL")).toHaveCount(0);
  await page.getByRole("button", { name: "Voir tout le passage" }).click();
  await expect(page.getByText("EN-TÊTE DU TRIBUNAL")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ouvrir au passage 3" })).toHaveAttribute(
    "href",
    `/documents/${document.id}?passage=2`,
  );
});

test.describe("assistant", () => {
  const ID = "0123456789abcdef01234567";
  const DOC = "0123456789abcdef01234568";
  const source = (number: number, chunkIndex: number) => ({
    number,
    documentId: DOC,
    title: "Contrat de bail",
    case: { id: ID, reference: "DOS-2026-0001" },
    chunkIndex,
    excerpt: "Le loyer est de 15 000 DH.",
    deleted: false,
  });
  const exchange: Exchange = {
    id: "0123456789abcdef01234569",
    question: "Quel est le loyer ?",
    answer: "Le loyer est de 15 000 DH [1], payable le 5 [2].",
    sources: [source(1, 0), source(2, 3)],
    hidden: false,
    feedback: null,
    askedAt: new Date().toISOString(),
  };
  const conversation = { id: ID, title: exchange.question, case: null, caseLost: false, updatedAt: exchange.askedAt };

  /** No conversation yet; the first answer comes when `answer` is called. */
  async function start(page: Page) {
    let listed: (typeof conversation)[] = [];
    let release: (ok: boolean) => void = () => {};
    await page.route("**/api/assistant/conversations?*", (route) =>
      route.fulfill({ json: { data: listed, total: listed.length, page: 1, limit: 30 } }),
    );
    await page.route("**/api/assistant/chat", async (route) => {
      const ok = await new Promise<boolean>((resolve) => (release = resolve));
      if (!ok) return route.fulfill({ status: 500, body: "" });
      listed = [conversation];
      const response: ChatResponse = { conversation, exchange, pendingCount: 0 };
      return route.fulfill({ status: 201, json: response });
    });
    await page.goto("/assistant");
    await expect(page.getByText("Aucune conversation.")).toBeVisible();
    await page.getByLabel("Question").fill(exchange.question);
    await page.getByRole("button", { name: "Envoyer" }).click();
    return { answer: (ok = true) => release(ok) };
  }

  test("lists a conversation as soon as its first question is sent", async ({ page }) => {
    const { answer } = await start(page);
    const list = page.getByRole("complementary", { name: "Conversations" });
    await expect(list.getByText(exchange.question)).toBeVisible();
    await expect(list.getByText("réponse en cours…")).toBeVisible();
    await expect(list.getByText("Aucune conversation.")).toHaveCount(0);
    answer();
    await expect(page.getByRole("article")).toBeVisible();
    await expect(list.getByRole("button", { name: /^Quel est le loyer/ })).toHaveAttribute("aria-current", "true");
    await expect(list.getByText(exchange.question)).toHaveCount(1);
  });

  test("takes it off the list when the answer fails", async ({ page }) => {
    const { answer } = await start(page);
    const list = page.getByRole("complementary", { name: "Conversations" });
    await expect(list.getByText("réponse en cours…")).toBeVisible();
    answer(false);
    await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
    await expect(list.getByText("Aucune conversation.")).toBeVisible();
  });

  test("an answer can be copied and rated, and its sources open their passage", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const { answer } = await start(page);
    answer();
    const sources = page.getByRole("group", { name: "Sources" }).getByRole("link");
    // Two passages of one document: not the same name twice.
    await expect(sources).toHaveText([
      "1Contrat de bail· DOS-2026-0001 · passage 1",
      "2Contrat de bail· DOS-2026-0001 · passage 4",
    ]);
    await expect(sources.nth(1)).toHaveAttribute("href", `/documents/${DOC}?passage=3`);
    await page.getByRole("button", { name: "Source 2 : Contrat de bail" }).click();
    await expect(page.getByRole("link", { name: "Ouvrir au passage 4" })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Copier la réponse et ses sources" }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("[2] Contrat de bail (DOS-2026-0001), passage 4");
    expect(copied).toContain("à vérifier");

    let status = 204;
    const sent: unknown[] = [];
    await page.route(`**/api/assistant/conversations/${ID}/exchanges/*`, (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status, body: "" });
    });
    const useful = page.getByRole("button", { name: "Réponse utile" });
    const useless = page.getByRole("button", { name: "Réponse pas utile" });
    await useful.click();
    await expect(useful).toHaveAttribute("aria-pressed", "true");
    await useful.click();
    await expect(useful).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => sent).toEqual([{ feedback: "UP" }, { feedback: null }]);
    status = 500;
    await useless.click();
    // Not saved: not shown as if it were.
    await expect(page.getByText("Serveur indisponible").first()).toBeVisible();
    await expect(useless).toHaveAttribute("aria-pressed", "false");
  });

  test("the conversation column folds, and stays folded", async ({ page }) => {
    await page.goto("/assistant");
    const panel = page.getByRole("region", { name: "Conversation" });
    const before = (await panel.boundingBox())!.width;
    await page.getByRole("button", { name: "Masquer les conversations" }).click();
    await expect.poll(async () => (await panel.boundingBox())!.width).toBeGreaterThan(before + 150);
    await page.reload();
    await expect(page.getByRole("button", { name: "Afficher les conversations" })).toBeVisible();
    await expect(page.locator("#conversation-list")).toBeHidden();
    await expect(page.getByRole("button", { name: "Nouvelle conversation" })).toBeVisible();
    // On a phone the list keeps its own button.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Mes conversations" }).click();
    await expect(page.locator("#conversation-list")).toBeVisible();
  });
});

test("the assistant role can add to its cases too", async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFile("assistant") });
  const page = await context.newPage();
  const { kase } = await busyCase(page);
  await page.goto(`/dossiers/${kase.id}`);
  await expect(page.getByRole("group", { name: "Ajouter au dossier" }).getByRole("button")).toHaveCount(3);
  // Can't change the status: shown as a badge.
  await expect(page.getByLabel("Changer le statut du dossier")).toHaveCount(0);
  await context.close();
});
