import { expect, test } from "@playwright/test";
import { waitForFormHydration } from "./support/hydration";

async function rejectCookiesIfVisible(page: import("@playwright/test").Page) {
  const reject = page.getByRole("button", { name: "Reject non-essential" });
  try {
    await reject.waitFor({ state: "visible", timeout: 2_000 });
    await reject.click();
  } catch {
    // A prior choice in this browser context legitimately means no banner.
  }
}

test.describe("first-demo journeys", () => {
  for (const path of ["/", "/fr", "/receptionist", "/fr/receptionniste"]) {
    test(path + " no longer offers the demo video", async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(
        page.getByRole("button", {
          name: /Watch the demo|Voir la démo|Watch the video|Regarder la vidéo/i,
        }),
      ).toHaveCount(0);
      await expect(page.locator("#on-the-job, video")).toHaveCount(0);
      if (path.includes("recept")) {
        await expect(page.locator("#try-it")).toBeVisible();
      }
    });
  }

  test("the retired interactive demo page sends visitors home", async ({
    request,
  }) => {
    const response = await request.get("/demo-video", { maxRedirects: 0 });
    expect([307, 308]).toContain(response.status());
    expect(new URL(response.headers()["location"]!, "http://x").pathname).toBe(
      "/",
    );
  });

  test("cookie rejection persists while the locale switch remains loop-free", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Reject non-essential" }).click();

    const consent = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("tradecatch-cookie-consent") || "null"),
    );
    expect(consent).toMatchObject({ version: 1, analytics: false });

    await page.locator("button[data-locale-trigger]:visible").click();
    await page.locator('button[data-locale-option="fr"]:visible').click();
    await expect(page).toHaveURL(/\/fr\/?$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(
      page.getByRole("button", { name: "Refuser les non essentiels" }),
    ).toHaveCount(0);

    await page.locator("button[data-locale-trigger]:visible").click();
    await page.locator('button[data-locale-option="en"]:visible').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("the demo request form says nothing was saved when durable storage is unavailable, keeps the answers and allows a safe retry", async ({
    page,
  }) => {
    await page.goto("/book-audit");
    await rejectCookiesIfVisible(page);

    await page.locator("#audit-field-firstName").fill("Jamie");
    await page.locator("#audit-field-lastName").fill("Demo");
    await page.getByRole("button", { name: "Continue" }).click();

    await page.locator("#audit-field-company").fill("TradeCatch E2E Plumbing");
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("radio", { name: /Plumbing/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.locator("#audit-field-email").fill("audit-wizard@example.test");

    await page.locator("#audit-field-phone").fill("514-555-0123");
    await page.getByRole("button", { name: "Continue" }).click();

    await page.locator("#audit-field-city").fill("Laval");
    await page.getByRole("button", { name: "Continue" }).click();

    await page.locator("#audit-field-serviceConsent").check();
    await page.getByRole("button", { name: "Review answers" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Check your answers, then send it over.",
      }),
    ).toBeVisible();

    const bodies: { idempotencyKey: string; company: string; email: string }[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/api/book-audit") && request.method() === "POST") {
        bodies.push(request.postDataJSON());
      }
    });

    const submit = page.locator('button[type="submit"]');
    await expect(submit).not.toHaveAttribute("aria-disabled", "true");
    const response = page.waitForResponse("**/api/book-audit");
    await submit.click();
    expect((await response).status()).toBe(503);

    // Never confirmed; the visitor is told plainly that nothing was saved.
    await expect(
      page.getByRole("heading", { name: "Got it. Your demo request is in." }),
    ).not.toBeVisible();
    const failure = page.getByTestId("audit-submit-error");
    await expect(failure).toBeVisible();
    await expect(failure).toContainText("your request was not saved");
    await expect(failure).toContainText("Your answers are kept");
    await expect(failure).toBeInViewport({ ratio: 1 });
    await expect(failure).toBeFocused();
    await expect(submit).toHaveAttribute("aria-busy", "false");
    await expect(submit).toBeEnabled();

    // The message is complete: wraps inside its box instead of being cut off.
    const fits = await failure.evaluate(
      (node) => node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1,
    );
    expect(fits).toBe(true);

    // The answers are still there, and a retry is the same request.
    await expect(
      page.getByRole("heading", {
        name: "Check your answers, then send it over.",
      }),
    ).toBeVisible();
    await expect(page.getByText("TradeCatch E2E Plumbing")).toBeVisible();
    const retry = page.waitForResponse("**/api/book-audit");
    await submit.click();
    expect((await retry).status()).toBe(503);
    expect(bodies).toHaveLength(2);
    expect(bodies[1].idempotencyKey).toBe(bodies[0].idempotencyKey);
    expect(bodies[1].company).toBe("TradeCatch E2E Plumbing");
    expect(bodies[1].email).toBe("audit-wizard@example.test");
  });

  test("founder-provisioned magic-link login reaches an authenticated Essential workspace", async ({
    page,
  }) => {
    const email = `pilot-${Date.now()}-${test.info().workerIndex}@example.test`;
    const provision = await page.request.post(
      "/api/missed-call/ops/provision-organization",
      {
        headers: {
          Authorization: "Bearer tradecatch-e2e-ops-secret-not-for-production",
          "X-Ops-Actor": "playwright-founder-gate",
        },
        data: {
          email,
          organizationName: "TradeCatch E2E Contractor",
          ownerName: "E2E Pilot Owner",
          locale: "en",
          plan: "essential",
        },
      },
    );
    expect(provision.status()).toBe(201);
    expect(await provision.json()).toMatchObject({
      ok: true,
      created: true,
      owner: { email },
      organization: {
        name: "TradeCatch E2E Contractor",
        plan: "essential",
      },
    });

    await page.goto("/login");
    await rejectCookiesIfVisible(page);
    await waitForFormHydration(page);

    await page.getByLabel("Work email").fill(email);
    await page
      .getByRole("button", { name: "Email me a sign-in link instead" })
      .click();
    await page
      .getByRole("button", { name: "Email me a sign-in link", exact: true })
      .click();

    const devLink = page.getByRole("link", { name: "Open workspace" });
    await expect(devLink).toBeVisible();
    const callbackUrl = await devLink.getAttribute("href");
    expect(callbackUrl).toBeTruthy();
    // An email gateway can inspect the same link without signing anyone in.
    const scan = await page.request.get(callbackUrl!);
    expect(scan.status()).toBe(200);
    expect(scan.headers()["referrer-policy"]).toBe("no-referrer");
    expect(scan.headers()["content-security-policy"]).toContain(
      "default-src 'none'",
    );
    expect(await scan.text()).toContain("Confirm your sign-in");
    expect((await page.request.get("/api/app/me")).status()).toBe(401);
    await page.request.head(callbackUrl!);
    await devLink.click();
    await expect(
      page.getByRole("heading", { name: "Confirm your sign-in" }),
    ).toBeVisible();
    await page.reload();
    expect((await page.request.get("/api/app/me")).status()).toBe(401);
    await page.getByRole("button", { name: "Confirm and sign in" }).click();
    await expect(page).toHaveURL(/\/app(?:\/)?$/);

    const me = await page.request.get("/api/app/me");
    expect(me.status()).toBe(200);
    const body = (await me.json()) as {
      user: { email: string };
      organization: { plan: string; name: string };
    };
    expect(body.user.email).toBe(email);
    expect(body.organization).toMatchObject({
      plan: "essential",
      name: "TradeCatch E2E Contractor",
    });
  });
});
