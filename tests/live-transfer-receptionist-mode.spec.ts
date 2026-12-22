import { expect, test } from "@playwright/test";
import { workspaceSession } from "./support/workspace-session";

/**
 * Live call transfer is Professional-only on the pricing page and in company
 * settings; Essential picks one receptionist mode (SMS or voice) in settings.
 * What is shown depends on the callTransfer launch switch, so the transfer
 * checks only run when the server was started with it on.
 */

const TRANSFER_ON = process.env.LAUNCH_ENABLE_CALL_TRANSFER === "1";
const SHOTS = process.env.TRADECATCH_E2E_SCREENSHOT_DIR;

function card(page: import("@playwright/test").Page, name: string) {
  return page.locator("main article").filter({
    has: page.getByRole("heading", { name, exact: true, level: 2 }),
  });
}

for (const viewport of [
  { name: "desktop", width: 1280, height: 900 },
  { name: "phone", width: 390, height: 844 },
]) {
  test.describe(viewport.name, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("pricing: transfer only on Professional, mode choice only on Essential", async ({ page }) => {
      await page.goto("/pricing");
      const essential = card(page, "Essential");
      const professional = card(page, "Professional");
      await expect(essential).toContainText("Your receptionist, your choice");
      await expect(professional).not.toContainText("Your receptionist, your choice");
      await expect(essential).not.toContainText("Live call transfer");
      if (TRANSFER_ON) {
        await expect(professional.getByTestId("offer-rail").locator("li")).toHaveCount(4);
        await expect(professional.getByTestId("offer-rail")).toContainText("Professional only");
        await expect(professional).toContainText(
          "Instantly transfer calls to a real person when customers request human assistance.",
        );
        await expect(page.locator("#compare")).toContainText("Live call transfer to a real person");
      }
      await expect(essential.getByTestId("offer-rail").locator("li")).toHaveCount(3);
      // The four-step rail must not push the card wider than the screen.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      if (SHOTS) {
        await professional.screenshot({ path: `${SHOTS}/pricing-professional-${viewport.name}.png` });
        await essential.screenshot({ path: `${SHOTS}/pricing-essential-${viewport.name}.png` });
      }
    });

    for (const plan of ["essential", "professional"] as const) {
      test(`settings: ${plan} sees what its plan allows`, async ({ page }) => {
        await workspaceSession(page, "en", plan);
        await page.goto("/app/settings");
        const form = page.locator("form").filter({ hasText: "Receptionist" }).first();
        await expect(form.getByRole("checkbox", { name: "Receptionist" })).toBeVisible();
        if (plan === "essential") {
          await expect(form.getByRole("radio", { name: /SMS receptionist/ })).toBeVisible();
          await expect(form.getByRole("radio", { name: /Voice receptionist/ })).toBeChecked();
          await expect(form.getByRole("checkbox", { name: /Transfer calls/ })).toHaveCount(0);
          if (TRANSFER_ON) await expect(form).toContainText("Professional only");
          // Choose SMS, save, and it survives a reload.
          await form.getByRole("radio", { name: /SMS receptionist/ }).check();
          await form.getByRole("button", { name: /save/i }).click();
          await expect(form.getByRole("status")).toBeVisible();
          await page.reload();
          await expect(
            page.getByRole("radio", { name: /SMS receptionist/ }),
          ).toBeChecked();
        } else {
          await expect(form.getByRole("radio")).toHaveCount(0);
          if (TRANSFER_ON) {
            const toggle = form.getByRole("checkbox", { name: /Transfer calls/ });
            await expect(toggle).toBeChecked();
            await toggle.uncheck();
            await form.getByRole("button", { name: /save/i }).click();
            await expect(form.getByRole("status")).toBeVisible();
            await page.reload();
            await expect(page.getByRole("checkbox", { name: /Transfer calls/ })).not.toBeChecked();
          }
        }
        if (SHOTS) {
          await form.screenshot({ path: `${SHOTS}/settings-${plan}-${viewport.name}.png` });
        }
      });
    }
  });
}
