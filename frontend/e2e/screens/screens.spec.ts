import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";
import { authFile, ROLES, type E2eRole } from "../accounts";

const OUTPUT = path.join(__dirname, "..", "..", "screens");
/** Screenshots at the first three; the others are measured only. */
const WIDTHS = [1440, 1024, 375, 1280, 768];
const PICTURE_WIDTHS = [1440, 1024, 375];

type Target = { name: string; url: string; prepare?: (page: Page) => Promise<void> };
type Measure = { page: string; width: number; [key: string]: unknown };

for (const role of ROLES) {
  // Split in three so that one role's pages load in parallel.
  for (const part of [0, 1, 2]) {
    test(`${role} ${part + 1}/3`, async ({ browser }) => {
      const context = await browser.newContext({ storageState: authFile(role) });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("console", (message) => message.type() === "error" && errors.push(message.text().slice(0, 200)));
      page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));

      mkdirSync(path.join(OUTPUT, role), { recursive: true });
      const measures: Measure[] = [];
      const targets = await targetsFor(page, role);
      for (const target of targets.filter((_, index) => index % 3 === part)) {
        errors.length = 0;
        await page.setViewportSize({ width: 1440, height: 900 });
        const startedAt = Date.now();
        await page.goto(target.url);
        await loaded(page);
        // networkidle itself waits for 500 ms of silence.
        const loadMs = Date.now() - startedAt - 500;
        try {
          await target.prepare?.(page);
        } catch (error) {
          errors.push(`prepare failed: ${String(error).slice(0, 200)}`);
        }
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
          await page.waitForTimeout(350);
          measures.push({ page: target.name, width, ...(width === 1440 && { loadMs }), ...(await measure(page)) });
          if (PICTURE_WIDTHS.includes(width)) {
            await page.screenshot({ path: path.join(OUTPUT, role, `${target.name}-${width}.png`), fullPage: true });
          }
        }
        const conversation = new URL(page.url()).searchParams.get("c");
        if (conversation) await page.request.delete(`/api/assistant/conversations/${conversation}`);
        if (errors.length > 0) measures.push({ page: target.name, width: 0, consoleErrors: [...new Set(errors)] });
      }
      writeFileSync(path.join(OUTPUT, `${role}-${part}.json`), JSON.stringify(measures, null, 1));
      await context.close();
    });
  }
}

async function targetsFor(page: Page, role: E2eRole): Promise<Target[]> {
  const get = async <T>(url: string): Promise<T[]> =>
    ((await (await page.request.get(`/api${url}`)).json()) as { data: T[] }).data;
  type Row = { id: string; title: string; displayName?: string; case?: { id: string; title: string } };
  const arabic = (row: Row) => /[\u0600-\u06ff]/.test(row.title ?? row.displayName ?? "");
  const documents = await get<Row>("/documents?status=READY&tag=volume&limit=100");
  const cases = await get<Row>("/cases?limit=100");
  const clients = await get<Row>("/clients?limit=100");
  const longest = <T extends Row>(rows: T[]) =>
    [...rows].sort((a, b) => (b.title ?? b.displayName ?? "").length - (a.title ?? a.displayName ?? "").length)[0];
  const frenchDocument = longest(documents.filter((row) => !arabic(row)));
  // In an Arabic case when there is one: the mixed "DOS-… · title" lines are what to look at.
  const arabicDocument =
    documents.find((row) => arabic(row) && row.case && /[\u0600-\u06ff]/.test(row.case.title)) ??
    documents.find(arabic) ??
    frenchDocument;
  const caseId = frenchDocument.case?.id;
  const arabicCase = cases.find(arabic);
  if (!arabicCase) throw new Error("No case with an Arabic title: run `npm run seed:volume` in backend/");

  const open = (button: string) => async (current: Page) => {
    await current.getByRole("button", { name: button }).first().click();
    await current.getByRole("dialog").waitFor();
  };
  const common: Target[] = [
    { name: "dashboard", url: "/tableau-de-bord" },
    { name: "cases", url: "/dossiers" },
    { name: "case-overview", url: `/dossiers/${caseId}` },
    { name: "case-documents", url: `/dossiers/${caseId}?tab=documents` },
    { name: "case-arabic", url: `/dossiers/${arabicCase.id}` },
    { name: "documents", url: "/documents" },
    { name: "document-arabic", url: `/documents/${arabicDocument.id}` },
    { name: "calendar-month", url: "/calendrier" },
  ];
  if (role === "assistant") return common;
  const full: Target[] = [
    ...common,
    { name: "clients", url: "/clients" },
    { name: "client-long", url: `/clients/${longest(clients.filter((row) => !arabic(row))).id}` },
    { name: "client-arabic", url: `/clients/${(clients.find(arabic) ?? clients[0]).id}` },
    { name: "case-deadlines", url: `/dossiers/${caseId}?tab=deadlines` },
    { name: "case-events", url: `/dossiers/${caseId}?tab=events` },
    { name: "case-analysis", url: `/dossiers/${caseId}?tab=analysis` },
    { name: "document-french", url: `/documents/${frenchDocument.id}` },
    { name: "calendar-week", url: "/calendrier?view=week" },
  ];
  if (role === "lawyer") {
    return [
      ...full,
      { name: "form-client", url: "/clients", prepare: open("Nouveau client") },
      { name: "form-case", url: "/dossiers", prepare: open("Nouveau dossier") },
      { name: "form-event", url: "/calendrier", prepare: open("Nouvel événement") },
      {
        name: "palette",
        url: "/tableau-de-bord",
        prepare: async (current) => {
          await current.getByRole("button", { name: "Rechercher ou aller à" }).click();
          // An Arabic word and a common one: cases, clients and documents.
          await current.getByRole("dialog").getByRole("combobox").fill("ال");
          await current.getByRole("group", { name: "Documents" }).waitFor();
        },
      },
      {
        name: "cases-selected",
        url: "/dossiers",
        prepare: async (current) => {
          for (const index of [1, 2, 3]) await current.getByRole("checkbox").nth(index).click();
        },
      },
      {
        name: "form-upload",
        url: "/documents",
        prepare: async (current) => {
          await open("Téléverser")(current);
          await current.locator("input[type=file]").setInputFiles({
            name: "مذكرة-جوابية-مع-طلب-إجراء-خبرة-نسخة-نهائية.docx",
            mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            buffer: Buffer.from("not sent"),
          });
        },
      },
    ];
  }
  return [
    ...full,
    { name: "users", url: "/utilisateurs" },
    {
      name: "search-results",
      url: "/assistant?mode=passages",
      prepare: async (current) => {
        await current.getByLabel("Passages à retrouver").fill("Quelle est la date de l'audience ?");
        await current.getByRole("button", { name: "Rechercher", exact: true }).click();
        await current.getByText("du plus au moins pertinent").waitFor({ timeout: 30_000 });
      },
    },
    {
      name: "assistant-answer",
      url: "/assistant",
      prepare: async (current) => {
        await current.getByLabel("Question").fill("متى الجلسة وفي أي قاعة؟");
        await current.getByRole("button", { name: "Envoyer" }).click();
        await current.getByText("Généré par IA, à vérifier").waitFor({ timeout: 60_000 });
      },
    },
  ];
}

/**
 * Data on screen: no request running, no skeleton, no "busy" region left. Network first: before the
 * page's own code runs there is no skeleton yet, and the page looks finished when it is empty.
 */
async function loaded(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  // The dashboard draws a chart when it comes on screen (components/when-visible.tsx).
  const showNext = () =>
    page.evaluate(() => {
      const waiting = document.querySelector("main [role=img]:has([data-slot=skeleton])");
      waiting?.scrollIntoView({ block: "center", inline: "center" });
      return waiting !== null;
    });
  for (let tries = 0; tries < 20 && (await showNext()); tries += 1) await page.waitForTimeout(150);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(
    () => !document.querySelector("main [data-slot=skeleton], main [aria-busy=true], main .animate-spin, main .animate-pivot"),
    null,
    { timeout: 20_000 },
  );
}

/** What can't be read: page wider than the screen, clipped tables, cut or wrongly aligned text. */
function measure(page: Page) {
  return page.evaluate(() => {
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    };
    const root = document.documentElement;
    const truncated = [...document.querySelectorAll<HTMLElement>("main *, [role=dialog] *")].filter(
      (element) =>
        visible(element) &&
        element.scrollWidth > element.clientWidth + 1 &&
        getComputedStyle(element).textOverflow === "ellipsis",
    );
    const tables = [...document.querySelectorAll<HTMLElement>("[data-slot=table-container]")];
    const clippedBy = tables.map((table) => table.scrollWidth - table.clientWidth).filter((excess) => excess > 1);
    return {
      pageOverflow: root.scrollWidth - root.clientWidth,
      height: root.scrollHeight,
      tableClippedPx: clippedBy,
      clippedColumns: tables.flatMap((table) => {
        const edge = table.getBoundingClientRect().right;
        return [...table.querySelectorAll("th")]
          .filter((cell) => visible(cell) && cell.getBoundingClientRect().right > edge + 1)
          .map((cell) => cell.textContent);
      }),
      columns: [...document.querySelectorAll("main th")].filter(visible).map((cell) => cell.textContent).join(" | "),
      truncated: truncated.length,
      truncatedWithoutTooltip: truncated.filter((element) => !element.closest("[title]")).length,
      truncatedExamples: [...new Set(truncated.map((element) => element.textContent?.trim().slice(0, 60)))].slice(0, 3),
      rightAlignedCells: [...document.querySelectorAll<HTMLElement>("main td, main td *, main dd")].filter(
        (element) => visible(element) && element.matches("[dir=auto]") && getComputedStyle(element).direction === "rtl" && getComputedStyle(element).textAlign !== "left" && getComputedStyle(element).display !== "inline",
      ).length,
    };
  });
}
