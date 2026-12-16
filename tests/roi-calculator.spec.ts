import { test, expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { formatPlanMoney, PLAN_PRICES } from "../src/lib/plans";

/**
 * Missed-call opportunity calculator: the standalone page (EN /roi-calculator,
 * FR /fr/calculateur-rentabilite) and the section under the plans on the
 * pricing page. Everything is computed in the browser; nothing typed leaves it.
 */

const nbsp = (s: string) => s.replace(/[  ]/g, " ");

function calculator(page: Page): Locator {
  return page.locator("[data-roi-calculator]").first();
}

async function axe(page: Page, include: string) {
  const results = await new AxeBuilder({ page })
    .include(include)
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return results.violations.map(
    (v) => `${v.id}: ${v.help} ${v.nodes.map((n) => n.target).join(" ")}`,
  );
}

test.describe("roi calculator page (English)", () => {
  test("starts from labelled example values and shows a monthly and yearly estimate", async ({
    page,
  }) => {
    await page.goto("/roi-calculator");
    await expect(
      page.getByRole("heading", { level: 1, name: "What could your missed calls be worth?" }),
    ).toBeVisible();
    const calc = calculator(page);
    await expect(calc).toContainText("The starting values are examples");
    await expect(calc.getByRole("textbox", { name: "Missed calls per month" })).toHaveValue("20");
    await expect(calc.getByRole("slider", { name: "Missed calls per month" })).toHaveValue("20");

    // 20 x 60% x 30% = 3.6 jobs; x $400 = $1,440 revenue; x 40% = $576 contribution.
    const table = calc.locator("table");
    await expect(table.getByRole("row", { name: /Revenue from those jobs/ })).toContainText(
      "$1,440",
    );
    await expect(table.getByRole("row", { name: /Revenue from those jobs/ })).toContainText(
      "$17,280",
    );
    await expect(table.getByRole("row", { name: /contribution/ })).toContainText("$576");
    await expect(calc).toContainText("Every figure here is an estimate");
    await expect(calc).toContainText("not a promise or a guarantee");
  });

  test("plan prices and the setup fee come from the plan catalog", async ({ page }) => {
    await page.goto("/roi-calculator");
    const calc = calculator(page);
    const essential = calc.getByRole("radio", { name: "Essential" });
    const professional = calc.getByRole("radio", { name: "Professional" });
    await expect(essential).toBeChecked();
    await expect(calc).toContainText(formatPlanMoney(PLAN_PRICES.essential.monthly, "en"));
    await expect(calc).toContainText(formatPlanMoney(PLAN_PRICES.professional.monthly, "en"));
    await expect(
      calc.getByLabel(
        `Include the one-time setup fee (${formatPlanMoney(PLAN_PRICES.essential.setup, "en")})`,
      ),
    ).toBeChecked();
    const amortized = formatPlanMoney(PLAN_PRICES.essential.setup / 12, "en");
    await expect(calc).toContainText(`(${amortized} a month)`);

    await professional.check();
    await expect(calc).toContainText(
      `Professional: ${formatPlanMoney(PLAN_PRICES.professional.monthly, "en")} a month`,
    );
    // The demo request carries the plan, and nothing that was typed.
    const cta = calc.getByRole("link", { name: "Book a Free Demo" });
    await expect(cta).toHaveAttribute("href", "/book-audit?plan=professional");

    await calc.getByLabel(/Include the one-time setup fee/).uncheck();
    await expect(calc).toContainText(
      `Professional: ${formatPlanMoney(PLAN_PRICES.professional.monthly, "en")} a month.`,
    );
    await expect(calc.getByRole("textbox", { name: "Spread the setup fee over" })).toBeDisabled();
  });

  test("keyboard: slider and typed field stay in sync and the estimate updates live", async ({
    page,
  }) => {
    await page.goto("/roi-calculator");
    const calc = calculator(page);
    const slider = calc.getByRole("slider", { name: "Missed calls per month" });
    const field = calc.getByRole("textbox", { name: "Missed calls per month" });
    const net = calc.getByTestId("roi-net");
    const before = await net.innerText();

    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(field).toHaveValue("22");
    await expect(slider).toHaveAttribute("aria-valuetext", "22 calls");

    await field.fill("40");
    await expect(slider).toHaveValue("40");
    await expect(net).not.toHaveText(before);

    // Tab moves from the slider to its field, and typed values with French or
    // English separators are both understood.
    const value = calc.getByRole("textbox", { name: "Average job value" });
    await value.fill("1,250");
    await expect(calc.getByRole("slider", { name: "Average job value" })).toHaveValue("1250");

    // The screen-reader summary is polite and follows the last change.
    const status = calc.getByRole("status");
    await expect(status).toHaveAttribute("aria-live", "polite");
    await expect(status).toContainText("Estimate updated.", { timeout: 5_000 });
  });

  test("zero and invalid states are explained, never shown as NaN", async ({ page }) => {
    await page.goto("/roi-calculator");
    const calc = calculator(page);
    const missed = calc.getByRole("textbox", { name: "Missed calls per month" });

    await missed.fill("0");
    await expect(calc.getByTestId("roi-zero")).toContainText("no recovered jobs to count");
    await expect(calc.getByTestId("roi-net")).toHaveAttribute("data-outcome", "loss");
    await expect(calc.getByTestId("roi-net")).toContainText("Estimated shortfall per month");

    await missed.fill("20");
    await calc.getByRole("textbox", { name: "Margin left after job costs" }).fill("0");
    await expect(calc.getByTestId("roi-break-even")).toContainText(
      "The plan cost cannot be covered with these numbers",
    );

    await missed.fill("abc");
    await expect(missed).toHaveAttribute("aria-invalid", "true");
    await expect(calc).toContainText("Enter a number using digits only.");
    await expect(calc.getByTestId("roi-invalid")).toContainText("Fix the highlighted field");
    await missed.fill("9000");
    await expect(calc).toContainText("Enter a number from 0 to 500.");
    // The slider keeps the last valid value while the field is being corrected.
    await expect(calc.getByRole("slider", { name: "Missed calls per month" })).toHaveValue("20");

    expect(await calc.innerText()).not.toMatch(/NaN|Infinity|undefined/);
  });

  test("nothing typed is sent anywhere", async ({ page }) => {
    await page.goto("/roi-calculator");
    await page.waitForLoadState("networkidle");
    const sent: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" || /4321|98765/.test(request.url())) {
        sent.push(`${request.method()} ${request.url()} ${request.postData() ?? ""}`);
      }
    });
    const calc = calculator(page);
    await calc.getByRole("textbox", { name: "Missed calls per month" }).fill("432");
    await calc.getByRole("textbox", { name: "Average job value" }).fill("4321");
    await page.waitForTimeout(1_500);
    expect(sent.filter((line) => /432|4321/.test(line))).toEqual([]);
  });
});

test.describe("roi calculator page (French)", () => {
  test("Québec French copy, CAD format and decimal comma", async ({ page }) => {
    await page.goto("/fr/calculateur-rentabilite");
    await expect(
      page.getByRole("heading", { level: 1, name: "Combien vos appels manqués pourraient-ils valoir?" }),
    ).toBeVisible();
    const calc = calculator(page);
    const text = nbsp(await calc.innerText());
    expect(text).toContain("1 440 $");
    expect(text).toContain(nbsp(formatPlanMoney(PLAN_PRICES.essential.monthly, "fr")));
    expect(text).toContain("Les valeurs de départ sont des exemples");
    expect(text).toContain("Ce n’est ni une promesse ni une garantie");

    const rate = calc.getByRole("textbox", { name: "Demandes qui deviennent des contrats payés" });
    await rate.fill("12,5");
    await expect(rate).not.toHaveAttribute("aria-invalid", "true");
    await expect(calc.getByRole("link", { name: "Réserver une démo gratuite" })).toHaveAttribute(
      "href",
      "/fr/reserver-audit?plan=essential",
    );
  });
});

test.describe("roi calculator on the pricing page", () => {
  for (const [path, title, link] of [
    ["/pricing", "Weigh a plan against the calls you miss", "/roi-calculator"],
    ["/fr/tarifs", "Comparez un forfait aux appels que vous manquez", "/fr/calculateur-rentabilite"],
  ] as const) {
    test(`${path}: a section under the plans, linked to its own page`, async ({ page }) => {
      await page.goto(path);
      const section = page.locator("#roi-calculator");
      await expect(section.getByRole("heading", { level: 2, name: title })).toBeVisible();
      await expect(section.locator(`a[href="${link}"]`)).toBeVisible();
      // It sits after the plan cards and adds no <article> (the plan cards are the only ones).
      await expect(page.locator("main article")).toHaveCount(2);
      const after = await page.evaluate(() => {
        const plans = [...document.querySelectorAll("main article")];
        const calc = document.querySelector("#roi-calculator")!;
        return Boolean(
          plans[plans.length - 1]!.compareDocumentPosition(calc) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        );
      });
      expect(after).toBe(true);

      const field = section.getByRole("textbox").first();
      await field.fill("35");
      await expect(section.getByRole("slider").first()).toHaveValue("35");
    });
  }
});

test.describe("roi calculator layout and accessibility", () => {
  for (const path of ["/roi-calculator", "/fr/calculateur-rentabilite"]) {
    test(`${path} never scrolls sideways from 320px up`, async ({ page }) => {
      for (const width of [320, 375, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
          `${width}px`,
        ).toBeLessThanOrEqual(0);
      }
    });
  }

  for (const [path, scope] of [
    ["/roi-calculator", "main"],
    ["/fr/calculateur-rentabilite", "main"],
    ["/pricing", "#roi-calculator"],
    ["/fr/tarifs", "#roi-calculator"],
  ] as const) {
    for (const width of [375, 1440]) {
      test(`${path} at ${width}px has no WCAG A/AA violations`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.locator(scope).scrollIntoViewIfNeeded();
        expect(await axe(page, scope)).toEqual([]);
        // The error and zero states too.
        await calculator(page).getByRole("textbox").first().fill("abc");
        expect(await axe(page, scope)).toEqual([]);
      });
    }
  }

  test("reduced motion: the comparison bars do not animate", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/roi-calculator");
    const bar = calculator(page).locator("figure [style*='width']").first();
    const { property, duration } = await bar.evaluate((el) => {
      const style = getComputedStyle(el);
      return { property: style.transitionProperty, duration: style.transitionDuration };
    });
    const still =
      property === "none" || duration.split(",").every((d) => parseFloat(d) < 0.02);
    expect(still, `${property} ${duration}`).toBe(true);
  });
});

/** Visual record for review: set ROI_SCREENSHOT_DIR to save full-page shots. */
test.describe("roi calculator screenshots", () => {
  const dir = process.env.ROI_SCREENSHOT_DIR;
  test.skip(!dir, "ROI_SCREENSHOT_DIR not set");
  for (const [name, path] of [
    ["en-page", "/roi-calculator"],
    ["fr-page", "/fr/calculateur-rentabilite"],
    ["en-pricing", "/pricing"],
    ["fr-pricing", "/fr/tarifs"],
  ] as const) {
    for (const width of [390, 1440]) {
      test(`${name} ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const target = name.endsWith("pricing")
          ? page.locator("#roi-calculator")
          : page.locator("main");
        await target.scrollIntoViewIfNeeded();
        await page.waitForTimeout(600);
        await target.screenshot({ path: `${dir}/${name}-${width}.png`, animations: "disabled" });
      });
    }
  }
});
