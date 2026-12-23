import AxeBuilder from "@axe-core/playwright";
import { expect as baseExpect, test } from "@playwright/test";
import { ADMINS, adminSession } from "./support/admin-session";

const expect = baseExpect.configure({ timeout: 15_000 });

test("launch readiness reports this server's real gaps and refuses anonymous callers", async ({
  page,
  request,
}) => {
  expect((await request.get("/api/admin/launch-readiness")).status()).toBe(401);

  await adminSession(page, ADMINS.super("19"));
  const body = await (
    await page.request.get("/api/admin/launch-readiness")
  ).json();
  const at = (name: string) =>
    body.checks.find(
      (check: { component: string }) => check.component === name,
    );
  // The harness has no database and allows developer sign-in, so nothing may look ready.
  expect(body.overall).toBe("failed");
  expect(body.pilot).toBe("failed");
  expect(at("database").status).not.toBe("ready");
  expect(at("security").status).not.toBe("ready");
  expect(at("stripe")).toMatchObject({
    stage: "not_configured",
    deferred: true,
    status: "needs_attention",
  });

  await page.goto("/admin/launch");
  const database = page
    .getByRole("listitem")
    .filter({ hasText: "DATABASE_URL is not set." });
  await expect(database).toBeVisible();
  await expect(database.getByText("Last verified: never")).toBeVisible();
  await expect(
    database.getByText("Set DATABASE_URL as an encrypted Worker secret."),
  ).toBeVisible();
});

test("launch readiness separates verified, deferred and failed components on a phone (UI contract)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await adminSession(page, ADMINS.super("35"));
  const check = (
    component: string,
    stage: string,
    detail: string,
    extra = {},
  ) => ({
    component,
    stage,
    detail,
    status: "needs_attention",
    deferred: false,
    lastVerifiedAt: null,
    actions: [],
    ...extra,
  });
  await page.route("**/api/admin/launch-readiness", (route) =>
    route.fulfill({
      json: {
        ok: true,
        overall: "failed",
        environment: {
          name: "production",
          production: false,
          detail: "This server cannot verify production.",
        },
        checks: [
          check("database", "production_verified", "Database proven.", {
            status: "ready",
            lastVerifiedAt: "2026-12-23T12:00:00.000Z",
          }),
          check("stripe", "pending_verification", "Stripe postponed.", {
            deferred: true,
          }),
          check("security", "failed", "Unsafe setting.", {
            status: "failed",
            actions: [
              "Run: node scripts/mark-database-environment.js production --yes",
            ],
          }),
        ],
      },
    }),
  );
  await page.goto("/admin/launch");
  const card = (text: string) =>
    page.getByRole("listitem").filter({ hasText: text });
  await expect(
    card("Database proven.").getByText(/production verified/i),
  ).toBeVisible();
  await expect(
    card("Database proven.").getByText(/Last verified: .*2026/),
  ).toBeVisible();
  await expect(card("Stripe postponed.").getByText(/deferred/)).toBeVisible();
  await expect(
    card("Stripe postponed.").getByText(/pending verification/i),
  ).toBeVisible();
  await expect(card("Unsafe setting.").getByText(/failed/i)).toBeVisible();
  await expect(
    page.getByText("This server cannot verify production."),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const audit = await new AxeBuilder({ page }).include("main").analyze();
  expect(audit.violations.map((violation) => violation.id)).toEqual([]);
});
