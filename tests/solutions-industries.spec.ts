import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import en from "../src/messages/en.json";
import fr from "../src/messages/fr.json";

/**
 * The Solutions menu, the industry pages it leads to, and the animated
 * "One call, three possible outcomes" section.
 */
const INDUSTRIES = ["home-services", "property-management", "restaurants", "barbershops"] as const;

async function open(page: Page, path: string, lang: "en" | "fr" = "en") {
  await page.context().clearCookies();
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  await page.waitForLoadState("networkidle");
}

const flow = (page: Page) => page.getByRole("group", { name: en.industriesPage.workflowTitle });

test.describe("Solutions menu", () => {
  test("opens on hover and lists every published industry", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "/");
    await page.locator("header nav").getByRole("link", { name: "Solutions" }).hover();
    const header = page.locator("header");
    for (const slug of INDUSTRIES)
      await expect(header.locator(`a[href="/industries/${slug}"]`).first()).toBeVisible();
    await header.locator('a[href="/industries/restaurants"]').click();
    await expect(page).toHaveURL(/\/industries\/restaurants$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("The room is full.");
  });

  test("works from the keyboard: opens, closes with Escape and gives focus back", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, "/fr", "fr");
    const toggle = page.getByRole("button", { name: fr.solutionsMenu.toggle });
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(page.locator('header a[href="/fr/industries/home-services"]').first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
  });

  test("the panel stays inside the window at the narrowest desktop width", async ({ page }) => {
    for (const [path, lang] of [["/", "en"], ["/fr", "fr"]] as const) {
      await page.setViewportSize({ width: 1080, height: 800 });
      await open(page, path, lang);
      await page.locator("header nav").getByRole("link", { name: "Solutions" }).hover();
      const box = (await page.locator(".tc-menu-panel").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(1080);
    }
  });

  test("the phone drawer has the same industries", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/");
    await page.getByRole("button", { name: en.nav.menu, exact: true }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("button", { name: "Solutions" }).click();
    for (const slug of INDUSTRIES) await expect(drawer.locator(`a[href="/industries/${slug}"]`)).toBeVisible();
    await drawer.locator('a[href="/industries/barbershops"]').click();
    await expect(page).toHaveURL(/\/industries\/barbershops$/);
    await expect(drawer).toHaveCount(0);
  });
});

test.describe("one call, three outcomes", () => {
  test("plays the three calls in turn, then rests, without moving the page", async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/industries/home-services");
    const stage = flow(page);
    await stage.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: "instant" }));
    await expect(stage).toHaveAttribute("data-running", "");
    const height = await stage.evaluate((el) => el.clientHeight);
    const outcomes = stage.locator("button[aria-pressed]");
    await expect(outcomes).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await expect(outcomes.nth(i)).toHaveAttribute("data-landed", "", { timeout: 15_000 });
      expect(await stage.evaluate((el) => el.clientHeight)).toBe(height);
    }
    await expect(stage).not.toHaveAttribute("data-running", "", { timeout: 6_000 });
    await expect(stage.getByRole("button", { name: en.industriesPage.demoPause })).toHaveCount(0);
  });

  test("can be paused, replayed, and sent to a chosen outcome", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "/industries/restaurants");
    const stage = flow(page);
    await stage.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 120, behavior: "instant" }));
    await stage.getByRole("button", { name: en.industriesPage.demoPause }).click();
    const step = await stage.getAttribute("data-step");
    await page.waitForTimeout(4_000);
    expect(await stage.getAttribute("data-step")).toBe(step);

    const chosen = stage.getByRole("button", { name: /Passed to the manager/ });
    await chosen.click();
    await expect(chosen).toHaveAttribute("aria-pressed", "true");
    await expect(stage.getByText("We're thirty people for a birthday.").first()).toBeVisible();
    await expect(chosen).toHaveAttribute("data-landed", "", { timeout: 12_000 });
    // A chosen call plays alone: it does not go on to another outcome.
    await page.waitForTimeout(3_500);
    await expect(chosen).toHaveAttribute("aria-pressed", "true");

    await stage.getByRole("button", { name: en.industriesPage.demoReplay }).click();
    await expect(stage.locator("button[aria-pressed]").first()).toHaveAttribute("aria-pressed", "true");
    await expect(stage).toHaveAttribute("data-step", "0");
  });

  test("with reduced motion nothing plays and a chosen call shows at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "/industries/barbershops");
    const stage = flow(page);
    await stage.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1_200);
    await expect(stage).toHaveAttribute("data-step", "4");
    await expect(stage).not.toHaveAttribute("data-running", "");
    await expect(stage.getByText("Can I get a fade Tuesday after five?")).toBeVisible();
    await stage.getByRole("button", { name: /Question answered/ }).click();
    await expect(stage).toHaveAttribute("data-step", "4");
    await expect(stage.getByText("A kid's cut is $25.").first()).toBeVisible();
  });
});

test.describe("industry pages", () => {
  for (const slug of INDUSTRIES)
    for (const lang of ["en", "fr"] as const)
      test(`${lang} ${slug}: no "Good to know", no overflow, no axe violations`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 900 });
          await open(page, `${lang === "fr" ? "/fr" : ""}/industries/${slug}`, lang);
          await expect(page.getByText(/^(Good to know|Bon à savoir)$/)).toHaveCount(0);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
          const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
          expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
        }
        expect(errors).toEqual([]);
      });

  test("a restaurant demo request arrives with its industry preselected", async ({ page }) => {
    await open(page, "/industries/restaurants");
    await expect(page.locator('main a[href*="book-audit"][href*="industry=restaurants"]').first()).toBeVisible();
  });
});
