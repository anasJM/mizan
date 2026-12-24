import path from "node:path";
import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { authFile, EMAILS, type E2eRole } from "./accounts";

/**
 * The core loop, in order, for the role of the project (playwright.config.ts): each step uses what
 * the one before created. Everything is removed or archived at the end.
 */
test.describe.configure({ mode: "serial" });

const DOCUMENT = path.join(__dirname, "..", "..", "docs", "demo-documents", "convocation-audience.pdf");
/** Free AI models: usually 10 s, but three roles share one queue and the backup model is slow. */
const ANALYSIS_TIMEOUT = 240_000;

type Created = { client?: string; kase?: string; document?: string; conversation?: string };
const created: Created = {};
const stamp = Date.now().toString(36).toUpperCase();
const roleOf = (): E2eRole => test.info().project.name as E2eRole;
const clientName = () => `E2E ${roleOf()} ${stamp}`;
const caseTitle = () => `E2E dossier ${roleOf()} ${stamp}`;

let consoleErrors: string[] = [];
test.beforeEach(({ page }) => {
  consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
});

test("dashboard loads", async ({ page }) => {
  await page.goto("/tableau-de-bord");
  await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
  await expect(page.getByText("Audiences et rendez-vous")).toBeVisible();
  await expect(page.getByText("Réessayer")).toHaveCount(0);
  // Only an admin sees the workload of every lawyer.
  await expect(page.getByText("Charge par avocat")).toHaveCount(roleOf() === "admin" ? 1 : 0);
  expect(consoleErrors).toEqual([]);
});

test("creates a client", async ({ page }) => {
  await page.goto("/clients");
  await page.getByRole("button", { name: "Nouveau client" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Type de client *").click();
  await page.getByRole("option", { name: "Personne morale" }).click();
  await dialog.getByLabel("Raison sociale *").fill(clientName());
  await dialog.locator("button[type=submit]").click();

  await expect(page).toHaveURL(/\/clients\/[0-9a-f]{24}/);
  created.client = idFromUrl(page);
  await expect(page.getByRole("heading", { name: clientName() })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("creates a case, or is refused when an assistant", async ({ page }) => {
  await page.goto("/dossiers");
  await expect(page.getByRole("row").nth(1)).toBeVisible();

  if (roleOf() === "assistant") {
    await expect(page.getByRole("button", { name: "Nouveau dossier" })).toHaveCount(0);
    const refused = await page.request.post("/api/cases", { data: {} });
    expect(refused.status()).toBe(403);
    // The rest of the loop needs a case: a lawyer opens it and assigns the assistant.
    created.kase = await openCaseForAssistant();
    return;
  }

  await page.getByRole("button", { name: "Nouveau dossier" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Client *").click();
  await page.getByPlaceholder("Nom, CIN, ICE, téléphone…").fill(clientName());
  await page.getByRole("option", { name: clientName() }).click();
  await dialog.getByLabel("Intitulé *").fill(caseTitle());
  await dialog.getByLabel("Type *").click();
  await page.getByRole("option", { name: "Civil", exact: true }).click();
  const lawyer = dialog.getByRole("checkbox", { name: "Maître Test E2E" });
  // Ticked and locked for the lawyer who opens the case.
  if (!(await lawyer.isChecked())) await lawyer.click();
  await dialog.getByRole("button", { name: "Créer le dossier" }).click();

  await expect(page).toHaveURL(/\/dossiers\/[0-9a-f]{24}/);
  created.kase = idFromUrl(page);
  await expect(page.getByRole("heading", { name: caseTitle() })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("uploads a document and gets its analysis", async ({ page }) => {
  test.setTimeout(ANALYSIS_TIMEOUT + 60_000);
  await page.goto(`/dossiers/${created.kase}?tab=documents`);
  await page.getByRole("button", { name: "Téléverser" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[type=file]").setInputFiles(DOCUMENT);
  await dialog.locator("button[type=submit]").click();
  await expect(page.getByText("Document ajouté · analyse IA en cours")).toBeVisible();

  const found = await page.request.get(`/api/documents?case=${created.kase}`);
  created.document = ((await found.json()) as { data: { id: string }[] }).data[0].id;
  await page.goto(`/documents/${created.document}`);
  await expect(page.getByText("Généré par IA, à vérifier")).toBeVisible({ timeout: ANALYSIS_TIMEOUT });
  // The convocation's hearing: what the AI must not get wrong.
  await expect(page.getByRole("button", { name: "Créer l'audience" }).first()).toBeVisible();
  const { analysis } = await getJson<{ analysis: { extractedDates: { date: string; suggestedEventType: string }[] } }>(
    page,
    `/documents/${created.document}`,
  );
  expect(analysis.extractedDates).toContainEqual(
    expect.objectContaining({ date: "2027-01-21", suggestedEventType: "HEARING" }),
  );
  expect(consoleErrors).toEqual([]);
});

test("asks the assistant a question", async ({ page }) => {
  test.setTimeout(180_000);
  // "Indexé" means that the assistant can read it, right away (finding N1 in docs/06-ux-fixes.md:
  // Atlas adds the passages to its index a few seconds after they are written).
  await page.goto(`/documents/${created.document}`);
  await expect(page.getByText("Indexé pour la recherche")).toBeVisible({ timeout: 120_000 });

  await page.goto("/assistant");
  // Limited to this case: the answer can only come from the document just added.
  const { reference } = await getJson<{ reference: string }>(page, `/cases/${created.kase}`);
  await page.getByRole("combobox").click();
  await page.getByPlaceholder("Référence, intitulé…").fill(reference);
  await page.getByRole("option", { name: reference }).click();
  await page.getByLabel("Question").fill("Quelle est la date de l'audience ?");
  await page.getByRole("button", { name: "Envoyer" }).click();

  await expect(page.getByText("Généré par IA, à vérifier")).toBeVisible({ timeout: 70_000 });
  // Before looking at the answer: a wrong one must be cleaned up too.
  await expect(page).toHaveURL(/\?c=[0-9a-f]{24}/);
  created.conversation = new URL(page.url()).searchParams.get("c") ?? undefined;
  await expect(page.getByRole("article")).toContainText("21 janvier 2027");

  // Rated, and still rated after a reload; then the source opens the document at the passage.
  await page.getByRole("button", { name: "Réponse utile" }).click();
  await expect(page.getByRole("button", { name: "Réponse utile" })).toHaveAttribute("aria-pressed", "true");
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("button", { name: "Réponse utile" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("group", { name: "Sources" }).getByRole("link").first().click();
  await expect(page).toHaveURL(new RegExp(`/documents/${created.document}\\?passage=\\d+$`));
  await expect(page.locator("mark")).toBeInViewport();
  expect(consoleErrors).toEqual([]);
});

test("creates a calendar event", async ({ page }) => {
  const title = `E2E rendez-vous ${stamp}`;
  const { reference } = await getJson<{ reference: string }>(page, `/cases/${created.kase}`);
  await page.goto("/calendrier");
  await page.getByRole("button", { name: "Nouvel événement" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Type *").click();
  await page.getByRole("option", { name: "Rendez-vous" }).click();
  await dialog.getByLabel("Intitulé *").fill(title);
  await dialog.locator("#event-case").click();
  await page.getByPlaceholder("Référence, intitulé…").fill(reference);
  await page.getByRole("option", { name: reference }).click();
  await dialog.getByRole("button", { name: "Ajouter le rendez-vous" }).click();
  await expect(page.getByText("Événement ajouté")).toBeVisible();

  await page.goto(`/dossiers/${created.kase}?tab=events`);
  await expect(page.getByText(title)).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("sees only the cases and pages of the role", async ({ page }) => {
  // A case of the other lawyer, without the tests' lawyer or assistant.
  const other = await request.newContext({ baseURL: baseUrl(), storageState: authFile("otherLawyer") });
  const { data } = (await (await other.get("/api/cases?status=ALL&limit=100")).json()) as {
    data: { id: string; title: string }[];
  };
  const { data: mine } = await getJson<{ data: { id: string }[] }>(page, "/cases?status=ALL&limit=100");
  const views = await Promise.all(
    data.slice(0, 30).map(async ({ id }) => (await (await other.get(`/api/cases/${id}`)).json()) as CaseTeam),
  );
  await other.dispose();
  const unassigned = views.find(
    ({ assignedLawyers, assignedAssistants }) =>
      assignedAssistants.length === 0 && assignedLawyers.every(({ name }) => name !== "Maître Test E2E"),
  );
  if (!unassigned) throw new Error("No case without the test accounts: run `npm run seed:volume` in backend/");

  await page.goto(`/dossiers/${unassigned.id}`);
  if (roleOf() === "admin") {
    await expect(page.getByRole("heading", { name: unassigned.title })).toBeVisible();
    await page.goto("/utilisateurs");
    await expect(page.getByRole("cell", { name: EMAILS.lawyer, exact: true })).toBeVisible();
    return;
  }
  await expect(page.getByText("Dossier introuvable")).toBeVisible();
  await expect(page.getByText(unassigned.title)).toHaveCount(0);
  expect(mine.map(({ id }) => id)).not.toContain(unassigned.id);
  // The same answer from the API, whatever the page shows.
  for (const [url, status] of [
    [`/api/cases/${unassigned.id}`, 404],
    [`/api/cases/${unassigned.id}/events`, 404],
    ["/api/users", 403],
  ] as const) {
    expect((await page.request.get(url)).status(), url).toBe(status);
  }
});

test.afterAll(async () => {
  // An admin, because an assistant can't delete a document or archive a case.
  const admin = await request.newContext({ baseURL: baseUrl(), storageState: authFile("admin") });
  const self = await request.newContext({ baseURL: baseUrl(), storageState: authFile(roleOf()) });
  if (created.conversation) await self.delete(`/api/assistant/conversations/${created.conversation}`);
  if (created.kase) {
    const { data } = (await (await admin.get(`/api/documents?case=${created.kase}`)).json()) as { data: { id: string }[] };
    for (const { id } of data) await admin.delete(`/api/documents/${id}`);
    const events = (await (await admin.get(`/api/cases/${created.kase}/events`)).json()) as { id: string }[];
    for (const { id } of events) await admin.delete(`/api/events/${id}`);
    await admin.patch(`/api/cases/${created.kase}/archive`);
  }
  if (created.client) await admin.patch(`/api/clients/${created.client}/archive`);
  await admin.dispose();
  await self.dispose();
});

type CaseTeam = {
  id: string;
  title: string;
  assignedLawyers: { name: string }[];
  assignedAssistants: { name: string }[];
};

async function openCaseForAssistant(): Promise<string> {
  const lawyer: APIRequestContext = await request.newContext({ baseURL: baseUrl(), storageState: authFile("lawyer") });
  const people = (await (await lawyer.get("/api/users/assignable")).json()) as { id: string; name: string }[];
  const idOf = (name: string) => people.find((person) => person.name === name)?.id;
  const response = await lawyer.post("/api/cases", {
    data: {
      client: created.client,
      title: caseTitle(),
      type: "CIVIL",
      assignedLawyers: [idOf("Maître Test E2E")],
      assignedAssistants: [idOf("Assistante Test E2E")],
    },
  });
  expect(response.status()).toBe(201);
  const { id } = (await response.json()) as { id: string };
  await lawyer.dispose();
  return id;
}

async function getJson<T>(page: Page, apiPath: string): Promise<T> {
  const response = await page.request.get(`/api${apiPath}`);
  expect(response.ok(), apiPath).toBe(true);
  return (await response.json()) as T;
}

function idFromUrl(page: Page): string {
  return new URL(page.url()).pathname.split("/")[2];
}

function baseUrl(): string {
  return test.info().project.use.baseURL ?? "http://localhost:3000";
}
