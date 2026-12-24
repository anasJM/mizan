import { expect, test, type Page } from "@playwright/test";
import type { CalendarData, CalendarDeadline, CalendarEvent, Dashboard, EventCase } from "../src/lib/types";
import { authFile } from "./accounts";

/**
 * Batch 4 of the UX fixes (docs/06-ux-fixes.md): the calendar and the dashboard. The calendar's data
 * is written here, around today, so the tests don't depend on the day they run; nothing is saved.
 */

const DAY_MS = 86_400_000;
const today = new Date().toISOString().slice(0, 10);
const kase: EventCase = {
  id: "a".repeat(24),
  reference: "DOS-2026-0042",
  title: "Litige bail commercial",
  status: "OPEN",
  court: "Tribunal de commerce de Casablanca",
};
/** The middle of next month: a whole month with nothing in the past. */
const nextMonth = (() => {
  const [year, month] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month, 15)).toISOString().slice(0, 7);
})();

function event(id: string, title: string, day: string, extra: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id,
    title,
    type: "HEARING",
    start: `${day}T09:30:00.000Z`,
    location: "Salle 4",
    case: kase,
    sourceDocument: null,
    participants: [],
    createdBy: null,
    permissions: { manage: false },
    ...extra,
  };
}
const deadline = (id: string, title: string, dueDate: string, done = false): CalendarDeadline => ({
  id,
  title,
  dueDate,
  done,
  case: kase,
});

/** Answers GET /events with what falls in the period asked for, like the API. */
async function useCalendar(page: Page, { events = [], deadlines = [] }: Partial<CalendarData>) {
  await page.route("**/api/events?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    const [from, to] = [query.get("from")!.slice(0, 10), query.get("to")!.slice(0, 10)];
    const within = (day: string) => day >= from && day < to;
    return route.fulfill({
      json: {
        events: events.filter(({ start }) => within(start.slice(0, 10))),
        deadlines: deadlines.filter(({ dueDate }) => within(dueDate)),
      },
    });
  });
}

const tiles = (page: Page) => page.locator(".mizan-calendar .rbc-event");
const checkbox = (page: Page) => page.getByRole("checkbox", { name: /Échéances terminées/ });

test.describe("calendar grid", () => {
  test("a tile says when, what and which case; the rest is in its tooltip", async ({ page }) => {
    await useCalendar(page, {
      events: [event("1", "Audience de plaidoirie", `${nextMonth}-10`), event("2", "Audience : licenciement", `${nextMonth}-11`)],
      deadlines: [deadline("3", "Relancer l'expert", `${nextMonth}-12`)],
    });
    await page.goto(`/calendrier?date=${nextMonth}-10`);
    await expect(tiles(page)).toHaveText(["09:30Plaidoirie0042DOS-2026-0042", "09:30Licenciement0042DOS-2026-0042", "Relancer l'expert0042DOS-2026-0042"]);
    await expect(tiles(page).first().getByText("Plaidoirie")).toBeVisible();
    await expect(tiles(page).first().getByText("0042", { exact: true })).toBeVisible();
    await expect(tiles(page).first().getByText(kase.reference)).toBeHidden();
    for (const text of ["Audience · 09:30", "Audience de plaidoirie", kase.title, kase.court!, "Salle 4"]) {
      await expect(page.locator(`.rbc-event[title*="${text}"], .rbc-event [title*="${text}"]`).first(), text).toBeVisible();
    }
    // The same facts for a screen reader, and the court in the details.
    await page.getByRole("button", { name: /Audience · 09:30\s[^]*DOS-2026-0042[^]*Tribunal de commerce/ }).first().press("Enter");
    const dialog = page.getByRole("dialog", { name: "Audience de plaidoirie" });
    await expect(dialog.getByText(kase.court!)).toBeVisible();
    await expect(dialog.getByText("Salle 4")).toBeVisible();
  });

  test("finished deadlines are hidden until asked for, and the choice is kept", async ({ page }) => {
    await useCalendar(page, {
      deadlines: [deadline("1", "À rendre", `${nextMonth}-10`), deadline("2", "Déjà rendu", `${nextMonth}-10`, true)],
    });
    await page.goto(`/calendrier?date=${nextMonth}-10`);
    await expect(tiles(page)).toHaveCount(1);
    await expect(page.getByText("Échéances terminées (1)")).toBeVisible();
    await checkbox(page).click();
    await expect(tiles(page)).toHaveCount(2);
    await page.reload();
    await expect(tiles(page)).toHaveCount(2);
    await checkbox(page).click();
    await expect(tiles(page)).toHaveCount(1);
  });

  const [tuesday, wednesday] = [2, 3].map((weekday) => {
    const tenth = new Date(`${nextMonth}-10T12:00:00Z`);
    return new Date(tenth.getTime() + ((weekday - tenth.getUTCDay() + 7) % 7) * DAY_MS).toISOString().slice(0, 10);
  });
  for (const width of [1024, 1440]) {
    test(`week view at ${width} px: the title of a short event is readable`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await useCalendar(page, {
        events: [
          event("1", "Audience de plaidoirie", tuesday),
          event("2", "Rendez-vous client", wednesday, { type: "MEETING" }),
        ],
      });
      await page.goto(`/calendrier?date=${tuesday}&view=week`);
      for (const [index, title] of ["Plaidoirie", "Rendez-vous"].entries()) {
        const tile = tiles(page).nth(index);
        await expect(tile).toContainText(title);
        // The bottom of the title's text against the bottom of the tile, which cuts what goes past it.
        const cut = await tile.evaluate((element, word) => {
          const text = [...element.querySelectorAll("bdi")].find((node) => node.textContent?.includes(word))!.firstChild!;
          const range = document.createRange();
          range.setStart(text, 0);
          range.setEnd(text, word.length);
          return range.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom;
        }, title);
        expect(cut, title).toBeLessThanOrEqual(1);
        // And no line cut in half under it.
        const halves = await tile.locator(".rbc-event-content > span").evaluate((element) => {
          const { top, bottom } = element.getBoundingClientRect();
          return ((bottom - top) / parseFloat(getComputedStyle(element).lineHeight)) % 1;
        });
        expect(halves, title).toBeCloseTo(0, 1);
      }
    });
  }
});

test.describe("calendar list", () => {
  const yesterday = new Date(Date.parse(today) - DAY_MS).toISOString().slice(0, 10);
  const hasPast = yesterday.slice(0, 7) === today.slice(0, 7);

  for (const [name, width, url] of [
    ["desktop", 1440, "/calendrier?view=list"],
    ["phone", 390, "/calendrier"],
  ] as const) {
    test(`${name}: starts today, the days before are one click away`, async ({ page }) => {
      test.skip(!hasPast, "The 1st of the month: no day before");
      await page.setViewportSize({ width, height: 844 });
      await useCalendar(page, {
        events: [event("1", "Audience de plaidoirie", today)],
        deadlines: [deadline("2", "Oubliée", yesterday), deadline("3", "Rendue", yesterday, true)],
      });
      await page.goto(url);
      await expect(page.locator("[data-day]")).toHaveCount(1);
      await expect(page.locator("[data-day]").first()).toContainText("aujourd'hui");
      await expect(page.locator("[data-day]").first()).toContainText(`${kase.court} · Salle 4`);
      await expect(page.locator("[data-day]").first()).toContainText(`${kase.reference} · ${kase.title}`);
      const past = page.getByRole("button", { name: "Voir les jours passés (1), dont 1 échéance en retard" });
      await past.click();
      await expect(page.locator("[data-day]")).toHaveCount(2);
      await expect(page.locator("[data-day]").first()).toContainText("Oubliée");
      await page.getByRole("button", { name: "Masquer les jours passés" }).click();
      await expect(page.locator("[data-day]")).toHaveCount(1);
    });
  }

  test("a link to a day brings it into view; the next month is at the end", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const days = Array.from({ length: 28 }, (_, index) => `${nextMonth}-${String(index + 1).padStart(2, "0")}`);
    await useCalendar(page, { events: days.map((day, index) => event(String(index), `Audience ${index + 1}`, day)) });
    await page.goto(`/calendrier?date=${days[19]}`);
    await expect(page.locator(`[data-day="${days[19]}"]`)).toBeInViewport({ ratio: 1 });
    await expect(page.locator(`[data-day="${days[0]}"]`)).not.toBeInViewport();
    await page.getByRole("main").getByRole("button").last().click();
    await expect(page.getByText("Rien de prévu ce mois-ci.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Mois précédent" })).toBeInViewport();
  });

  test("« Mois », « Semaine » and « Liste » show the same day", async ({ page }) => {
    await useCalendar(page, { events: [event("1", "Audience de plaidoirie", today)] });
    await page.goto("/calendrier");
    await expect(tiles(page)).toHaveCount(1);
    for (const mode of ["Liste", "Semaine", "Mois"]) {
      await page.getByRole("group", { name: "Affichage" }).getByRole("button", { name: mode }).click();
      await expect(page.getByRole("main").getByText("laidoirie").first(), mode).toBeVisible();
    }
  });
});

test.describe("dashboard", () => {
  const getDashboard = async (page: Page) => (await (await page.request.get("/api/dashboard?period=30d")).json()) as Dashboard;

  test("a long delay never hides the coming days", async ({ browser }) => {
    for (const account of ["admin", "lawyer"] as const) {
      const context = await browser.newContext({ storageState: authFile(account) });
      const page = await context.newPage();
      const { deadlines } = await getDashboard(page);
      const { items, total, overdueCount } = deadlines;
      const late = items.filter(({ dueDate }) => dueDate < today).length;
      expect(overdueCount).toBeGreaterThan(8);
      expect(items).toHaveLength(8);
      expect(items.length - late).toBe(Math.min(4, total - overdueCount));
      expect(items.map(({ dueDate }) => dueDate)).toEqual(items.map(({ dueDate }) => dueDate).sort());

      await page.goto("/tableau-de-bord");
      await expect(page.getByRole("heading", { name: `En retard (${overdueCount})` })).toBeVisible();
      await expect(page.getByRole("heading", { name: `7 prochains jours (${total - overdueCount})` })).toBeVisible();
      await context.close();
    }
  });

  test("today comes first on a phone, the figures first on a computer", async ({ page }) => {
    const top = async (text: string) => (await page.getByText(text, { exact: true }).first().boundingBox())!.y;
    await page.goto("/tableau-de-bord");
    await expect(page.getByText("Dossiers actifs")).toBeVisible();
    expect(await top("Dossiers actifs")).toBeLessThan(await top("Audiences et rendez-vous"));

    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => (await top("Audiences et rendez-vous")) < (await top("Dossiers actifs"))).toBe(true);
    // The charts are side by side: the page is no wider, and the last one can be reached.
    const last = page.getByText("Dossiers par type", { exact: true });
    await expect(last).not.toBeInViewport();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    await page.getByRole("button", { name: /^Voir les \d+ dernières actions$/ }).click();
    await expect(page.getByRole("button", { name: /dernières actions$/ })).toHaveCount(0);
  });

  test("no case name is cut in the deadlines", async ({ page }) => {
    const { deadlines } = await getDashboard(page);
    for (const width of [375, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/tableau-de-bord");
      const card = page.locator("[data-slot=card]", { hasText: "En retard et dans les 7 prochains jours" });
      for (const { case: found } of deadlines.items) await expect(card.getByText(found.title, { exact: true }).first()).toBeVisible();
      const cut = await card.evaluate((element) =>
        [...element.querySelectorAll("li *")].filter((node) => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1).length,
      );
      expect(cut, `${width} px`).toBe(0);
    }
  });
});
