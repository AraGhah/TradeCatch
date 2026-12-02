import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import en from "../src/messages/en.json";
import fr from "../src/messages/fr.json";
import { schedulingVerified } from "../src/lib/launch-flags";

/**
 * The home page benefits band that replaced the demo video section: four
 * outcome cards and one "Book a Free Demo" action, in both languages and at
 * phone, tablet and desktop widths. The video itself stays on /receptionist
 * (demo-and-pilot.spec.ts); the hero phone demo is covered by call-demo.spec.ts.
 */
const MESSAGES = { en, fr } as const;
const HOME = { en: "/", fr: "/fr" } as const;
// The test server inherits this process environment (playwright.config.ts).
const SCHEDULING_LIVE = schedulingVerified(process.env);
const BOOK = { en: "/book-audit", fr: "/fr/reserver-audit" } as const;

const WIDTHS = [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

function band(page: Page, lang: keyof typeof MESSAGES) {
  return page
    .getByRole("region", { name: MESSAGES[lang].home.benefitsBand.headline })
    .filter({ visible: true });
}

for (const lang of ["en", "fr"] as const) {
  const copy = MESSAGES[lang].home.benefitsBand;

  for (const size of WIDTHS) {
    test(`HOME-BENEFITS ${lang} ${size.name}: four cards, one demo action, no video section`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto(HOME[lang]);

      // Exactly one band is shown at a time (desktop and mobile share the HTML).
      const section = band(page, lang);
      await expect(section).toHaveCount(1);
      await section.scrollIntoViewIfNeeded();
      await expect(section.getByRole("heading", { level: 2 })).toHaveText(copy.headline);
      await expect(section).toContainText(copy.intro);

      const cards = section.getByRole("list", { name: copy.label }).getByRole("listitem");
      await expect(cards).toHaveCount(4);
      for (const [i, item] of copy.items.entries()) {
        await expect(cards.nth(i).getByRole("heading", { level: 3 })).toHaveText(item.title);
        // Booking is described as live only once the operator has verified it.
        const body = i === 1 && !SCHEDULING_LIVE ? copy.bookingPending : item.body;
        await expect(cards.nth(i).locator("p")).toHaveText(body);
      }

      const action = section.getByRole("link", { name: MESSAGES[lang].cta.bookFreeDemo });
      await expect(action).toBeVisible();
      await expect(action).toHaveAttribute("href", BOOK[lang]);

      // The retired video section and its card are gone from the home page.
      await expect(page.getByText(MESSAGES[lang].demoStories.headline)).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: new RegExp(MESSAGES[lang].demoStories.cards.underTheSink.title) }),
      ).toHaveCount(0);

      // The hero phone demo is still there, with the call chosen first.
      const tabs = page
        .getByRole("tablist", { name: MESSAGES[lang].callDemo.ui.workflowLabel })
        .filter({ visible: true })
        .getByRole("tab");
      await expect(tabs).toHaveCount(2);
      await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");

      // Nothing in the band spills sideways.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      const box = await section.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
    });
  }

  test(`HOME-BENEFITS ${lang}: the band passes axe on its dark background`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(HOME[lang]);
    const section = band(page, lang);
    await section.scrollIntoViewIfNeeded();
    // Let the scroll reveal settle so axe measures the final colours.
    await expect(section.locator("[data-reveal]").first()).toHaveClass(/is-visible/);
    const results = await new AxeBuilder({ page }).include("#benefits").analyze();
    expect(results.violations).toEqual([]);
  });
}

test("HOME-BENEFITS: the demo action opens the booking page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const section = band(page, "en");
  await section.scrollIntoViewIfNeeded();
  await section.getByRole("link", { name: en.cta.bookFreeDemo }).click();
  await expect(page).toHaveURL(/\/book-audit$/);
});
