/**
 * Choosing a phone setup, as a customer and as staff, on a production build with
 * in-memory stores. The harness has no telephony provider configured, so nothing
 * here can buy, call or text a real number.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ADMINS, OPS_SECRET, adminSession } from "./support/admin-session";
import { workspaceSession } from "./support/workspace-session";

const SHOTS = process.env.PHONE_SETUP_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};
const orgIdOf = async (page: Page): Promise<string> =>
  (await (await page.request.get("/api/app/me")).json()).organization.id;

async function expectAccessible(page: Page, include: string) {
  const { violations } = await new AxeBuilder({ page })
    .include(include)
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
}
const expectNoSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

const forwarding = {
  method: "carrier_forwarding",
  mode: "missed_calls_only",
  existingNumberE164: "514 201-0100",
  carrier: "rogers",
  device: "iphone",
  usedForPersonal: false,
};
const put = (page: Page, id: string, expectedVersion: number, request: object, submit = true) =>
  page.request.put(`/api/businesses/${id}/phone-setup`, {
    data: { expectedVersion, submit, request, notifyEmail: "owner@example.test" },
  });

test.describe("phone setup", () => {
  test("Essential: onboarding keeps a dedicated number choice through a refresh", async ({ page }) => {
    await workspaceSession(page, "en", "essential");
    await page.goto("/app/onboarding");
    await page.getByLabel("Services", { exact: true }).fill("Drain cleaning, water heaters");
    await page.getByLabel(/email/i).first().fill("owner@example.test");
    await shot(page, "onboarding-1-business-en");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Business hours" })).toBeVisible();
    await page.getByRole("checkbox", { name: "Saturday" }).check();
    await page.getByLabel("Saturday: closes at").fill("12:00");
    await expectAccessible(page, "#main, main");
    await shot(page, "onboarding-2-hours-en");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("How would you like to receive business calls?")).toBeVisible();

    // The helper recommends; it never selects by itself.
    const a = page.getByRole("radio", { name: /Get a dedicated business number/ });
    const b = page.getByRole("radio", { name: /Keep my existing business number/ });
    await page.getByRole("radio", { name: "Yes" }).check();
    await expect(page.getByText(/We recommend a dedicated business number/)).toBeVisible();
    await expect(a).not.toBeChecked();
    await expect(b).not.toBeChecked();

    // Keyboard selection.
    await a.focus();
    await page.keyboard.press("Space");
    await expect(a).toBeChecked();
    const autosaved = page.waitForResponse(
      (r) => r.url().includes("/phone-setup") && r.request().method() === "PUT" && r.ok(),
    );
    await page.getByLabel("Preferred area code").fill("514");
    await autosaved;
    await expect
      .poll(async () => {
        const res = await page.request.get(`/api/businesses/${await orgIdOf(page)}/phone-setup`);
        return (await res.json()).phoneSetup.request.preferredAreaCode;
      })
      .toBe("514");

    await page.reload();
    await expect(a).toBeChecked();
    await expect(page.getByLabel("Preferred area code")).toHaveValue("514");

    // Missing fields are named next to the field.
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Check the highlighted fields.")).toBeVisible();
    await expect(page.getByLabel("Your cellphone")).toHaveAttribute("aria-invalid", "true");

    await page.getByLabel("Preferred city or region").fill("Laval");
    await page.getByLabel("Your cellphone").fill("514 201-0142");
    await page.getByRole("button", { name: "Continue" }).click();
    // Essential has one way of answering; the others are shown locked, not selectable.
    await expect(page.getByText(/During business hours, your phone rings first/)).toBeVisible();
    await expect(page.getByRole("radio", { name: /Answer missed calls only/ })).toBeChecked();
    await expect(page.getByRole("radio", { name: /Answer every call/ })).toHaveCount(0);
    await expect(page.getByText(/Upgrade to Professional/)).toBeVisible();
    await expect(page.getByText(/We confirm that your number can ring your phone first/)).toBeVisible();
    await expectAccessible(page, "form");
    await shot(page, "onboarding-dedicated-en");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Your phone setup is saved.", { exact: false })).toBeVisible();
    await expect(page.getByText(/Not confirmed yet/)).toBeVisible();
    await shot(page, "onboarding-5-test-en");

    await page.goto("/app/calls/settings");
    const panel = page.locator("section", { has: page.locator("#phone-connection-title") });
    await expect(panel.getByText("Setup pending")).toBeVisible();
    await expect(panel.getByText("Not assigned yet")).toBeVisible();
    await expect(panel.getByText("Our team assigns your TradeCatch number.")).toBeVisible();
    await expectAccessible(page, "main");
    await shot(page, "settings-dedicated-en");
  });

  test("Professional (French, phone width): keeps the existing number with carrier steps", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await workspaceSession(page, "fr", "professional");
    await page.goto("/fr/app/calls/settings");
    await page.getByRole("button", { name: "Choisir ma configuration" }).click();
    await page.getByRole("radio", { name: /Conserver mon numéro professionnel actuel/ }).check();
    await page.getByLabel("Votre numéro d’affaires actuel").fill("514 201-0100");
    await page.getByLabel("Fournisseur de téléphonie").selectOption("bell");
    await page.getByLabel("Type de téléphone").selectOption("android");
    const personal = page.getByRole("group", { name: /aussi ce numéro pour vos appels personnels/ });
    await personal.getByRole("radio", { name: "Oui" }).check();
    await expect(page.getByRole("button", { name: "Prendre plutôt un numéro dédié" })).toBeVisible();
    await personal.getByRole("radio", { name: "Non" }).check();
    await page.getByRole("radio", { name: /Répondre à tous les appels/ }).first().check();
    await page.getByLabel("Courriel pour les avis d’appels").fill("proprio@example.test");
    await expectNoSidewaysScroll(page);
    await expectAccessible(page, "main");
    await shot(page, "settings-form-fr-mobile");
    await page.getByRole("button", { name: "Enregistrer la configuration" }).click();
    await expect(page.getByText("Configuration téléphonique enregistrée.")).toBeVisible();
    await expect(page.getByText("Activer le renvoi d’appels avec Bell")).toBeVisible();
    // Bell publishes a menu, not codes: none may be shown.
    await expect(page.locator("#phone-connection-title").locator("xpath=ancestor::section")).not.toContainText("*21*");
    await expectNoSidewaysScroll(page);
    await shot(page, "settings-existing-fr-mobile");
  });

  test("another business and a signed-out visitor are refused; money and numbers are out of reach", async ({
    page,
    browser,
  }) => {
    await workspaceSession(page, "en", "essential");
    const mine = await orgIdOf(page);
    expect((await put(page, mine, 0, forwarding)).status()).toBe(200);
    expect((await put(page, mine, 0, forwarding)).status(), "stale version").toBe(409);
    expect(
      (await put(page, mine, 1, { ...forwarding, tradecatchNumberE164: "+14382010188" })).status(),
      "a customer cannot name a TradeCatch number",
    ).toBe(400);
    expect((await page.request.post(`/api/admin/businesses/${mine}/phone-setup`, { data: { action: "provision_number", confirm: "BUY" } })).status()).toBeGreaterThanOrEqual(401);

    const context = await browser.newContext();
    const other = await context.newPage();
    expect((await other.request.get(`/api/businesses/${mine}/phone-setup`)).status()).toBe(401);
    await workspaceSession(other, "en", "professional");
    for (const res of [
      await other.request.get(`/api/businesses/${mine}/phone-setup`),
      await put(other, mine, 1, forwarding),
    ]) {
      expect([403, 404]).toContain(res.status());
    }
    await context.close();
  });

  test("staff review a request, assign a number, and cannot order one here", async ({ page, browser }) => {
    test.setTimeout(120_000);
    const customer = await (await browser.newContext()).newPage();
    await workspaceSession(customer, "en", "professional");
    const id = await orgIdOf(customer);
    expect((await put(customer, id, 0, forwarding)).status()).toBe(200);

    await adminSession(page, ADMINS.super("02"));
    await page.goto(`/admin/businesses/${id}`);
    const card = page.locator("section", { has: page.locator("#admin-phone-setup") }).last();
    await expect(card.getByText("Keep my existing business number")).toBeVisible();
    await expect(card.getByText("514 201-0100").first()).toBeVisible();
    await expect(card.getByText("Rogers", { exact: true })).toBeVisible();

    await card.getByLabel("Order a new number").fill("BUY");
    await card.getByRole("button", { name: "Order number" }).click();
    await expect(card.getByText(/not configured in this environment/)).toBeVisible();

    await card.getByLabel("Assign a number TradeCatch already owns").fill("514 201-0100");
    await card.getByRole("button", { name: "Assign number" }).click();
    await expect(card.getByText(/customer’s own number/)).toBeVisible();
    const last = String(Date.now()).slice(-4);
    await card.getByLabel("Assign a number TradeCatch already owns").fill(`438 201-${last}`);
    await card.getByRole("button", { name: "Assign number" }).click();
    await expect(card.getByText("Done.")).toBeVisible();
    // Not answering yet: the codes must not be usable.
    await expect(card.getByText(/Do not turn forwarding on yet/)).toBeVisible();
    await expect(card).not.toContainText(`438201${last}#`);
    await expectAccessible(page, "#main, main");
    await shot(page, "admin-phone-setup-en");

    // The customer sees the number, and is told to wait before forwarding to it.
    await customer.goto("/app/calls/settings");
    await expect(customer.getByText(`438 201-${last}`).first()).toBeVisible();
    await expect(customer.getByText(/Do not turn forwarding on yet/)).toBeVisible();
    await shot(customer, "settings-existing-en");
    await customer.context().close();
  });

  test("a live forwarded line: codes to copy or dial, and an automatic check", async ({ page, browser }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await workspaceSession(page, "en", "essential");
    const id = await orgIdOf(page);
    expect((await put(page, id, 0, { ...forwarding, device: "android" })).status()).toBe(200);
    const number = `+1438202${String(Date.now()).slice(-4)}`;
    const staff = await (await browser.newContext()).newPage();
    await adminSession(staff, ADMINS.super("20"));
    await staff.goto("/admin");
    expect(
      await staff.evaluate(
        ([url, value]) =>
          fetch(url!, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "assign_number", number: value }),
          }).then((r) => r.status),
        [`/api/admin/businesses/${id}/phone-setup`, number],
      ),
    ).toBe(200);
    await staff.context().close();
    // Without a transfer number, activation needs an email address for messages.
    const { settings } = await (await page.request.get("/api/app/receptionist")).json();
    const saved = await page.request.put("/api/app/receptionist", {
      data: { ...settings, notifyEmail: "owner@example.test" },
    });
    expect(saved.status(), await saved.text()).toBe(200);
    const live = await page.request.post("/api/receptionist/ops/profile", {
      headers: { Authorization: `Bearer ${OPS_SECRET}`, "X-Ops-Actor": "e2e" },
      data: { organizationId: id, phoneNumberE164: number, activated: true },
    });
    expect(live.status(), await live.text()).toBe(200);

    // The harness has no checking number: the server offers nothing and dials nothing.
    const api = `/api/businesses/${id}/phone-setup/forwarding-check`;
    expect((await (await page.request.get(api)).json()).forwardingCheck.available).toBe(false);
    const refused = await page.request.post(api, { data: { action: "start" } });
    expect([refused.status(), (await refused.json()).code]).toEqual([503, "check_not_configured"]);
    await page.goto("/app/calls/settings");
    const code = `*61*${number.slice(2)}#`;
    await expect(page.getByText(code)).toBeVisible();
    await expect(page.getByRole("button", { name: "Check my forwarding" })).toHaveCount(0);
    await page.getByRole("button", { name: `Copy: Turn on ${code}` }).click();
    await expect(page.getByText("Copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
    await expect(page.getByRole("link", { name: `Open in phone app: Turn on ${code}` })).toHaveAttribute(
      "href",
      `tel:${encodeURIComponent(code)}`,
    );

    // With the feature on (simulated answers): idle, calling, then the result.
    let latest: object | null = null;
    let polls = 0;
    let weekly = false;
    await page.route(`**${api}`, async (route) => {
      const body = route.request().postDataJSON() as { action: string; enabled?: boolean } | null;
      const at = new Date().toISOString();
      if (body?.action === "start") latest = { status: "pending", trigger: "manual", mode: "missed_calls_only", startedAt: at, finishedAt: null };
      else if (body) weekly = body.enabled === true;
      else if (latest && ++polls >= 1) latest = { ...latest, status: "not_forwarded", finishedAt: at };
      await route.fulfill({
        json: { ok: true, forwardingCheck: { available: true, latest, weekly: { enabled: weekly, nextDueAt: weekly ? at : null }, canEnableWeekly: true } },
      });
    });
    await page.reload();
    await page.getByRole("button", { name: "Check my forwarding" }).click();
    await expect(page.getByText(/We are calling your number now/)).toBeVisible();
    await expect(page.getByText(/Forwarding looks turned off/)).toBeVisible();
    await page.getByLabel("Check every week").click();
    await expect(page.getByLabel("Check every week")).toBeChecked();
    await expect(page.getByText(/Next check:/)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectAccessible(page, "main");
    await shot(page, "forwarding-check-en-mobile");
  });

  for (const [path, title, compare] of [
    ["/pricing", "Your business. Your number. Your choice.", "Phone & Call Management"],
    ["/fr/tarifs", "Votre entreprise. Votre numéro. Votre choix.", "Téléphone et gestion des appels"],
  ] as const) {
    test(`${path} offers both options on both plans`, async ({ page }) => {
      for (const width of [1366, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const section = page.locator("#phone-setup");
        await expect(section.getByRole("heading", { level: 2 })).toHaveText(title);
        await expect(section.getByRole("heading", { level: 3 })).toHaveCount(2);
        const table = page.locator("#compare table");
        await table.scrollIntoViewIfNeeded();
        await expect(table.getByText(compare)).toBeVisible();
        await expect(page.locator("#compare")).toContainText("*");
        await expectNoSidewaysScroll(page);
        if (SHOTS) {
          // Reveal-on-scroll content is hidden until it has been seen.
          await page.evaluate(async () => {
            for (let y = 0; y < document.body.scrollHeight; y += 500) {
              window.scrollTo(0, y);
              await new Promise((r) => setTimeout(r, 60));
            }
            window.scrollTo(0, 0);
          });
          await page.waitForTimeout(700);
        }
        const name = `${path.replaceAll("/", "_").slice(1)}-${width}`;
        await shot(page, name);
        if (SHOTS) {
          await section.screenshot({ path: `${SHOTS}/${name}-choice.png` });
          await page.locator("#compare").screenshot({ path: `${SHOTS}/${name}-compare.png` });
        }
      }
      await expectAccessible(page, "#phone-setup");
      await expectAccessible(page, "#compare");
    });
  }
});
