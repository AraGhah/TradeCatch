import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { totpCode } from "../src/product/security/totp";
import { ADMINS, adminSession } from "./support/admin-session";

test("platform sales dashboard requires MFA and an admin token, renders safely, and recovers from errors", async ({
  page,
}, testInfo) => {
  const email = "sales-admin@example.test";
  const provision = await page.request.post(
    "/api/missed-call/ops/provision-organization",
    {
      headers: {
        Authorization: "Bearer tradecatch-e2e-ops-secret-not-for-production",
        "X-Ops-Actor": "sales-dashboard-test",
      },
      data: {
        email,
        organizationName: "Sales Admin Fixture",
        ownerName: "Sales Administrator",
        locale: "en",
        plan: "professional",
      },
    },
  );
  expect(provision.status()).toBe(201);
  const login = await page.request.post("/api/auth/magic-link", {
    data: { email, locale: "en" },
  });
  const { devToken } = await login.json();
  expect(devToken).toBeTruthy();
  await page.goto(
    `/api/auth/callback?token=${encodeURIComponent(devToken)}&locale=en`,
  );
  await page
    .getByRole("button", { name: "Confirm and sign in", exact: true })
    .click();
  // A platform administrator lands on the admin area, where the MFA gate takes over.
  await expect(page).toHaveURL(/\/admin\/?$/);
  expect((await page.request.get("/api/admin/sales-leads")).status()).toBe(403);
  const me = await (await page.request.get("/api/app/me")).json();
  const endpoint = `/api/businesses/${me.organization.id}/security/mfa`;
  const setup = await page.request.post(endpoint);
  expect(setup.status()).toBe(200);
  const { secret } = await setup.json();
  const verified = await page.request.post(endpoint, {
    data: { code: totpCode(secret) },
  });
  expect(verified.status()).toBe(200);
  expect((await page.request.get("/api/admin/sales-leads")).status()).toBe(401);
  expect((await page.request.post("/api/auth/admin-token")).status()).toBe(200);
  // Fully authenticated access reaches the real storage guard, with no database
  // in the browser harness. PostgreSQL records are verified by integration tests.
  expect((await page.request.get("/api/admin/sales-leads")).status()).toBe(503);

  let fails = false;
  await page.route("**/api/admin/sales-leads*", (route) => {
    if (fails)
      return route.fulfill({ status: 503, json: { error: "unavailable" } });
    const current = Number(
      new URL(route.request().url()).searchParams.get("page"),
    );
    return route.fulfill({
      json: {
        ok: true,
        page: current,
        hasMore: current === 1,
        leads:
          current === 1
            ? [
                {
                  id: "bal_sales_fixture",
                  company: "Synthetic Sales Company",
                  firstName: "Alex",
                  lastName: "Martin",
                  email: "alex@example.invalid",
                  phone: "+15145550101",
                  city: "Laval",
                  trade: "Plumbing",
                  language: "fr",
                  mainProblem: '<img src=x onerror="alert(1)">',
                  stage: "new",
                  createdAt: "2026-10-23T15:00:00.000Z",
                },
              ]
            : [],
      },
    });
  });
  await page.goto("/admin/sales");
  await expect(
    page.getByRole("heading", { name: "TradeCatch sales leads", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: /Synthetic Sales Company/ }),
  ).toBeVisible();
  await expect(
    page.getByText('<img src=x onerror="alert(1)">', { exact: false }),
  ).toBeVisible();
  await expect(page.locator("table img")).toHaveCount(0);
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(axe.violations).toEqual([]);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    page.getByText("No sales leads yet.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  fails = true;
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Sales leads could not be loaded." }),
  ).toContainText("Sales leads could not be loaded.");
  fails = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByText("alex@example.invalid", { exact: true }),
  ).toBeVisible();
  await page.goto("/fr/admin/sales");
  await expect(
    page.getByRole("heading", { name: "Prospects de TradeCatch", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("alex@example.invalid", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("native-sales-crm.png"),
    fullPage: true,
  });
});

test("the sales leads page never stays on loading: stalled renewal, stalled body, expired admin token", async ({
  page,
}) => {
  await adminSession(page, ADMINS.super("36"));
  const API = "**/api/admin/sales-leads*";
  const empty = { ok: true, page: 1, hasMore: false, leads: [] };
  const failed = page
    .getByRole("alert")
    .filter({ hasText: "No answer arrived in time." });
  const loading = page.getByText("Loading sales leads…");
  await page.clock.install();

  // The API answers 401 and the sign-in renewal never answers. This used to hold the page for good.
  await page.route("**/api/auth/refresh", () => {});
  await page.route(API, (route) =>
    route.fulfill({ status: 401, json: { error: "Not signed in." } }),
  );
  const renewal = page.waitForRequest("**/api/auth/refresh");
  await page.goto("/admin/sales");
  await expect(loading).toBeVisible();
  await renewal;
  await page.clock.runFor(9_000);
  await expect(page.getByText("taking longer than usual")).toBeVisible();
  await page.clock.runFor(22_000);
  await expect(loading).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: /\S/ }).first()).toBeVisible();

  // Retry works once the service is back.
  await page.unroute("**/api/auth/refresh");
  await page.unroute(API);
  await page.route(API, (route) => route.fulfill({ json: empty }));
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByText("No sales leads yet.")).toBeVisible();

  // A request that never answers ends as a timeout.
  await page.unroute(API);
  await page.route(API, () => {});
  await page.reload();
  await expect(loading).toBeVisible();
  await page.clock.runFor(31_000);
  await expect(failed).toBeVisible();
  await expect(loading).toHaveCount(0);

  // The two-hour administrator token ran out while the page was open: it is renewed, not reported.
  await page.unroute(API);
  await page.context().clearCookies({ name: "tc_admin" });
  const token = page.waitForResponse("**/api/auth/admin-token");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  expect((await token).status()).toBe(200);
  // The harness has no database, so the authorized answer is the storage error.
  await expect(
    page.getByRole("alert").filter({ hasText: "Sales leads could not be loaded." }),
  ).toBeVisible();
});
