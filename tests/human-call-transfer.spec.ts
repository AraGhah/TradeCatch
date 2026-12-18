import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { workspaceSession } from "./support/workspace-session";

/**
 * The transfer part of the receptionist settings, and the attempts in the call
 * history. Live transfer is withheld by default, so this file needs the launch flag
 * and the demo phone client on the test server:
 *
 *   LAUNCH_ENABLE_CALL_TRANSFER=1 MISSED_CALL_ALLOW_DEMO=1 npx playwright test human-call-transfer
 */
test.skip(
  process.env.LAUNCH_ENABLE_CALL_TRANSFER !== "1" ||
    process.env.MISSED_CALL_ALLOW_DEMO !== "1",
  "needs LAUNCH_ENABLE_CALL_TRANSFER=1 and MISSED_CALL_ALLOW_DEMO=1",
);

const OPS = {
  Authorization: "Bearer tradecatch-e2e-ops-secret-not-for-production",
  "X-Ops-Actor": "playwright-transfer",
};

async function openSettings(page: Page, locale: "en" | "fr") {
  await workspaceSession(page, locale, "professional");
  const me = await (await page.request.get("/api/app/me")).json();
  const linked = await page.request.post("/api/missed-call/ops/link-organization", {
    headers: OPS,
    data: { organizationId: me.organization.id, missedCallClientId: "client_demo" },
  });
  expect(linked.ok()).toBe(true);
  await edit(page, locale);
}

async function edit(page: Page, locale: "en" | "fr") {
  await page.goto(`${locale === "fr" ? "/fr" : ""}/app/receptionist`);
  await page
    .getByRole("button", { name: locale === "fr" ? "Modifier la configuration" : "Edit configuration" })
    .click();
}

test("the owner sets a direct transfer with backups, and it is still there after a reload", async ({
  page,
}, info) => {
  await openSettings(page, "en");
  const section = page.getByTestId("transfer-settings");
  await expect(section.getByRole("radio", { name: /With an introduction/ })).toBeChecked();
  await expect(section.getByLabel("Time to accept after picking up (seconds)")).toBeVisible();

  await section.getByLabel("Primary transfer number").fill("+14389957350");
  for (const [n, phone] of [[1, "+14389957351"], [2, "+14389957352"]] as const) {
    await section.getByRole("button", { name: "Add a backup number" }).click();
    await section.getByLabel(`Backup number ${n}`, { exact: true }).fill(phone);
  }
  await section.getByRole("radio", { name: /Directly/ }).check();
  await expect(section.getByLabel("Time to accept after picking up (seconds)")).toHaveCount(0);
  await section.getByLabel("When transfers may ring").selectOption("business_hours");
  await section.getByLabel("Ring time for each number (seconds)").fill("20");
  await section.screenshot({ path: info.outputPath("transfer-en.png") });

  const axe = await new AxeBuilder({ page })
    .include('[data-testid="transfer-settings"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: /saved/i })).toBeVisible();

  await edit(page, "en");
  await expect(section.getByRole("radio", { name: /Directly/ })).toBeChecked();
  await expect(section.getByLabel("Primary transfer number")).toHaveValue("+14389957350");
  await expect(section.getByLabel("Backup number 2", { exact: true })).toHaveValue("+14389957352");
  await expect(section.getByLabel("When transfers may ring")).toHaveValue("business_hours");
  await expect(section.getByLabel("Ring time for each number (seconds)")).toHaveValue("20");

  // A wrong number is explained, and nothing is saved.
  await section.getByLabel("Backup number 1", { exact: true }).fill("911");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText(/One of the phone numbers is not valid/)).toBeVisible();
});

test("in French on a phone, the section fits and every attempt of a call is listed", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/ai-receptionist/calls", (route) =>
    route.fulfill({
      json: {
        timezone: "America/Toronto",
        calls: [
          {
            id: "c1",
            callSid: "call-1",
            fromE164: "+15145559876",
            language: "fr",
            status: "completed",
            state: "completed",
            startedAt: "2026-12-17T15:00:00Z",
            callbackRequest: { preferredTime: "demain matin" },
            transfers: [
              { targetName: "General line", status: "failed", failure: "voicemail", connectSeconds: 21 },
              { targetName: "Backup line", status: "completed", answerConfirmed: true, connectSeconds: 14, talkSeconds: 184 },
            ],
          },
        ],
      },
    }),
  );
  await openSettings(page, "fr");
  const section = page.getByTestId("transfer-settings");
  await expect(section.getByText("Avec présentation (recommandé)")).toBeVisible();
  await section.screenshot({ path: info.outputPath("transfer-fr.png") });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await page.goto("/fr/app/receptionist");
  await page.getByRole("button", { name: "Voir l’historique des appels" }).or(
    page.getByRole("button", { name: /historique/i }),
  ).first().click();
  await page.getByText(/Plus de détails|Voir plus/i).first().click();
  await expect(page.getByText(/Numéro principal: messagerie vocale/)).toBeVisible();
  await expect(page.getByText(/Numéro de relève 1: quelqu’un a pris l’appel/)).toBeVisible();
  await expect(page.getByText(/3m 04s de conversation/)).toBeVisible();
  await expect(page.getByText("demain matin")).toBeVisible();
});

test("public pages describe transfers instead of saying calls are never transferred", async ({ page }) => {
  // The flag is read when a page is built: this needs a server built with it on.
  const banned = /does not transfer|never transfers|never transferred|Transfer calls to a person|ne transfère pas|ne transfère jamais|jamais transférés/i;
  for (const path of [
    "/faq",
    "/fr/faq",
    "/terms-of-service",
    "/fr/terms-of-service",
    "/emergency-service-disclaimer",
    "/receptionist",
    "/fr/receptionist",
    "/one-pager",
    "/industries/property-management",
    "/fr/industries/property-management",
  ]) {
    await page.context().clearCookies(); // the language cookie would turn the next page French
    const response = await page.goto(path);
    expect(response?.status(), path).toBeLessThan(400);
    // Accordion answers are in the page even while closed.
    expect(await page.locator("main").textContent(), path).not.toMatch(banned);
  }
  await page.context().clearCookies();
  await page.goto("/faq");
  await expect(page.getByText(/put the call through to your emergency line/).first()).toBeAttached();
  await page.goto("/fr/faq");
  await expect(page.getByText(/transférer l’appel à votre ligne d’urgence/).first()).toBeAttached();
});
