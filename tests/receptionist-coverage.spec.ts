/**
 * When the receptionist answers, plan by plan: what the pricing page promises,
 * what each customer can set, and what the server refuses. In-memory stores and
 * no telephony provider: nothing here can reach a real phone.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { ADMINS, adminSession } from "./support/admin-session";
import { workspaceSession } from "./support/workspace-session";

const SHOTS = process.env.COVERAGE_SHOTS;
const orgIdOf = async (page: Page): Promise<string> =>
  (await (await page.request.get("/api/app/me")).json()).organization.id;

/** A submitted setup with a number assigned by staff: the line exists, nothing is live. */
async function connect(page: Page, browser: Browser, admin: string, mode: string) {
  const id = await orgIdOf(page);
  const put = await page.request.put(`/api/businesses/${id}/phone-setup`, {
    data: {
      expectedVersion: 0,
      submit: true,
      notifyEmail: "owner@example.test",
      request: {
        method: "tradecatch_number",
        mode,
        preferredAreaCode: "514",
        preferredCity: "Laval",
        contractorPhoneE164: "514 201-0142",
      },
    },
  });
  expect(put.status(), await put.text()).toBe(200);
  const staff = await (await browser.newContext()).newPage();
  await adminSession(staff, ADMINS.super(admin));
  await staff.goto("/admin");
  const status = await staff.evaluate(
    ([url, number]) =>
      fetch(url!, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "assign_number", number }),
      }).then(async (r) => `${r.status} ${r.ok ? "" : await r.text()}`),
    [`/api/admin/businesses/${id}/phone-setup`, `+1438203${String(Date.now()).slice(-4)}`],
  );
  expect(status.trim()).toBe("200");
  await staff.context().close();
  return id;
}

async function check(page: Page, include: string) {
  const { violations } = await new AxeBuilder({ page })
    .include(include)
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
}

const COPY = {
  en: {
    path: "/pricing",
    title: "When does your receptionist answer?",
    cards: ["Your backup receptionist", "Your full-time AI receptionist"],
    group: "Receptionist Availability",
    locked: "Immediate daytime AI answering",
  },
  fr: {
    path: "/fr/tarifs",
    title: "Quand votre réceptionniste répond-elle?",
    cards: ["Votre réceptionniste de relève", "Votre réceptionniste virtuelle à temps plein"],
    group: "Disponibilité de la réceptionniste",
    locked: "Réponse immédiate par l’IA en journée",
  },
};

for (const [locale, copy] of Object.entries(COPY)) {
  for (const width of [1366, 390]) {
    test(`pricing ${locale} ${width}: positioning, example day and comparison`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(copy.path);
      for (const line of copy.cards) await expect(page.getByText(line).first()).toBeVisible();
      const timeline = page.locator("#coverage");
      await expect(timeline.getByRole("heading", { level: 2 })).toHaveText(copy.title);
      await expect(timeline.getByRole("heading", { level: 3 })).toHaveText(["Essential", "Professional"]);
      await timeline.scrollIntoViewIfNeeded();
      await page.waitForTimeout(600);
      if (SHOTS) await timeline.screenshot({ path: `${SHOTS}/timeline-${locale}-${width}.png` });
      await check(page, "#coverage");
      const table = page.locator("#compare table");
      await table.scrollIntoViewIfNeeded();
      await expect(table.getByText(copy.group)).toBeVisible();
      const cells = table.getByRole("row", { name: copy.locked }).getByRole("cell");
      await expect(cells.nth(0)).toContainText(/Not included|Non inclus/);
      await expect(cells.nth(1)).toContainText(/Included|Inclus/);
      if (SHOTS) {
        await page.waitForTimeout(900);
        await page.locator("#compare").screenshot({ path: `${SHOTS}/compare-${locale}-${width}.png` });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/pricing-${locale}-${width}.png`, fullPage: true });
      }
    });
  }
}

test("Essential: hours are editable, other modes are locked in the page and on the server", async ({ page, browser }) => {
  await workspaceSession(page, "en", "essential");
  await page.goto("/app/calls/settings");
  // Hours can be set before any phone setup exists.
  await expect(page.locator("#business-hours").getByRole("button", { name: "Save hours" })).toBeVisible();
  const id = await connect(page, browser, "42", "missed_calls_only");
  await page.goto("/app/calls/settings");
  await expect(page.getByRole("heading", { name: "AI Receptionist Availability" })).toBeVisible();
  const card = page.locator("#business-hours");
  await card.getByText("Edit hours, closed days and holidays").click();
  await card.getByRole("checkbox", { name: "Saturday" }).check();
  await card.getByRole("button", { name: "Add a date" }).click();
  await card.getByRole("button", { name: "Save hours" }).click();
  await expect(card.getByRole("alert")).toHaveText(/Choose a date/);
  await card.getByLabel("Date", { exact: true }).fill("2027-07-01");
  await card.getByRole("button", { name: "Save hours" }).click();
  await expect(card.getByText("Business hours saved.")).toBeVisible();
  await expect(card).toContainText("Sat");
  await check(page, "#main, main");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dashboard-essential.png`, fullPage: true });

  const saved = await (await page.request.get(`/api/businesses/${id}/business-hours`)).json();
  expect(JSON.stringify(saved)).toContain("2027-07-01");
  for (const aiCallMode of ["ai_answers_all", "after_hours_only", "business_hours_only"]) {
    const res = await page.request.put(`/api/businesses/${id}/ai-call-handling`, {
      data: { aiCallMode, routingMethod: "tradecatch_number", contractorPhoneE164: "+15142010142" },
    });
    expect([res.status(), (await res.json()).code], aiCallMode).toEqual([403, "plan_upgrade_required"]);
  }
  // Nor through the older settings form or the phone setup.
  const { settings } = await (await page.request.get("/api/app/receptionist")).json();
  const { phoneSetup } = await (await page.request.get(`/api/businesses/${id}/phone-setup`)).json();
  for (const res of [
    await page.request.put("/api/app/receptionist", {
      data: { ...settings, notifyEmail: "owner@example.test", callHandlingMode: "after_hours" },
    }),
    await page.request.put(`/api/businesses/${id}/phone-setup`, {
      data: {
        expectedVersion: phoneSetup.version,
        submit: true,
        request: { ...phoneSetup.request, mode: "ai_answers_all" },
      },
    }),
  ]) {
    expect([res.status(), (await res.json()).code], res.url()).toEqual([403, "plan_upgrade_required"]);
  }
});

test("Professional (French, phone width): a custom schedule, with overlaps refused", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await workspaceSession(page, "fr", "professional");
  await connect(page, browser, "43", "ai_answers_all");
  await page.goto("/fr/app/calls/settings");
  await page.getByRole("radio", { name: /Créer un horaire personnalisé/ }).last().check();
  await page.getByRole("button", { name: "Ajouter une règle" }).click();
  await page.getByRole("group", { name: "Règle 2" }).getByRole("checkbox", { name: "Lun" }).check();
  await expect(page.getByText(/Les règles 1, 2 se chevauchent/)).toBeVisible();
  await page.getByRole("group", { name: "Règle 2" }).getByRole("button", { name: "Retirer" }).click();
  await expect(page.getByText(/se chevauchent/)).toHaveCount(0);
  await check(page, "#main, main");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dashboard-professional-fr-mobile.png`, fullPage: true });
});

test("staff see what was asked for next to what really works", async ({ page, browser }) => {
  const customer = await (await browser.newContext()).newPage();
  await workspaceSession(customer, "en", "essential");
  const id = await orgIdOf(customer);
  await customer.context().close();
  await adminSession(page, ADMINS.super("41"));
  await page.goto(`/admin/businesses/${id}`);
  const card = page.locator("section", { has: page.locator("#admin-coverage") }).last();
  await expect(card.getByText("Requested mode")).toBeVisible();
  await expect(card.getByText("Not confirmed")).toBeVisible();
  await expect(card.getByText("Can move to Professional")).toBeVisible();
  await check(page, "#main, main");
  if (SHOTS) await card.screenshot({ path: `${SHOTS}/admin-coverage.png` });
});

test("the new routes refuse other businesses, signed-out callers and invalid data", async ({ page, browser }) => {
  await workspaceSession(page, "en", "essential");
  const id = await orgIdOf(page);
  const hours = { businessHours: { start: "09:00", end: "17:00", days: [1] }, timezone: "America/Toronto" };
  const info = { name: "Acme", industry: "", services: [], serviceAreas: [], languages: ["en"], phone: "" };
  const out = await (await browser.newContext()).newPage();
  const other = await (await browser.newContext()).newPage();
  await workspaceSession(other, "en", "professional");
  for (const [route, data] of [["business-hours", hours], ["business-info", info]] as const) {
    const url = `/api/businesses/${id}/${route}`;
    expect((await page.request.put(url, { data })).status(), route).toBe(200);
    expect((await page.request.put(url, { data: { ...data, plan: "professional" } })).status(), route).toBe(400);
    expect((await out.request.put(url, { data })).status(), route).toBe(401);
    expect([403, 404], route).toContain((await other.request.put(url, { data })).status());
  }
  expect(
    (await page.request.put(`/api/businesses/${id}/business-hours`, { data: { ...hours, timezone: "Mars/Base" } })).status(),
  ).toBe(400);
  await out.context().close();
  await other.context().close();
});

test("Answering hours: its own menu entry, where the owner picks a mode and the hours", async ({ page, browser }) => {
  await workspaceSession(page, "en", "professional");
  await page.goto("/app");
  await page.getByRole("link", { name: "Answering hours" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Answering mode and hours" })).toBeVisible();
  // Before the phone is connected: the hours can already be saved.
  await expect(page.locator("#business-hours").getByRole("button", { name: "Save hours" })).toBeVisible();
  await connect(page, browser, "44", "ai_answers_all");
  await page.goto("/app/availability");
  await page.getByRole("radio", { name: /custom schedule/i }).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Call handling saved.", { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: /custom schedule/i })).toBeChecked();
  await expect(page.locator("#business-hours").getByRole("button", { name: "Save hours" })).toBeVisible();
  await expect(page.locator("#connection-test")).toHaveCount(0);
  await check(page, "#main, main");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/availability-pro.png`, fullPage: true });
});

test("Answering hours (French, phone width, Essential): other modes are locked", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await workspaceSession(page, "fr", "essential");
  await connect(page, browser, "45", "missed_calls_only");
  await page.goto("/fr/app/disponibilite");
  await expect(page.getByRole("heading", { level: 1, name: "Mode et heures de réponse" })).toBeVisible();
  await expect(page.locator('input[name="aiCallMode"]:enabled')).toHaveCount(1);
  await check(page, "#main, main");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/availability-essential-fr-mobile.png`, fullPage: true });
});
