import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import en from "../src/messages/en.json";
import fr from "../src/messages/fr.json";

/**
 * The homepage call demonstrations: the hero's Phone call / SMS switch and
 * the three-tab simulator. They start silent, fetch a recording only when
 * the visitor asks for sound, play one recording at a time across the whole
 * page, and stop it whenever the view, the trade or the language changes.
 * Nothing here talks to a phone, SMS or calendar provider.
 */
const MESSAGES = { en, fr } as const;

// Headless Chrome needs no output device to advance <audio>; the harness
// browser is kept (executablePath) and only the autoplay gate is relaxed.
test.use({
  launchOptions: {
    executablePath: process.env.TRADECATCH_E2E_CHROME_PATH || undefined,
    args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"],
  },
  viewport: { width: 1440, height: 900 },
});

async function trackAudio(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __audio: HTMLMediaElement[]; __playing: () => string[] };
    w.__audio = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (!w.__audio.includes(this)) w.__audio.push(this);
      return play.call(this);
    };
    w.__playing = () => w.__audio.filter((a) => !a.paused).map((a) => new URL(a.src).pathname);
  });
}
const playing = (page: Page) =>
  page.evaluate(() => (window as unknown as { __playing: () => string[] }).__playing());

function views(page: Page, lang: keyof typeof MESSAGES) {
  const m = MESSAGES[lang].callDemo;
  const hero = page
    .locator("figure", { has: page.getByRole("tablist", { name: m.ui.workflowLabel }) })
    .filter({ visible: true })
    .first();
  const simTabs = page.getByRole("tablist", { name: m.sim.tabsLabel }).filter({ visible: true }).first();
  const sim = page.locator(".tc-tabs", { has: simTabs }).filter({ visible: true }).first();
  const panel = sim.locator('[role="tabpanel"]:not([hidden])');
  return { m, hero, simTabs, sim, panel };
}

for (const lang of ["en", "fr"] as const) {
  test(`CALLDEMO-01 ${lang}: the hero shows the call first, silently, and plays one recording on request`, async ({ page }) => {
    await trackAudio(page);
    const audio: string[] = [];
    page.on("request", (r) => r.url().includes("/demo-audio/") && audio.push(r.url()));
    await page.goto(lang === "en" ? "/" : "/fr");
    const { m, hero } = views(page, lang);
    const tabs = hero.getByRole("tab");
    await expect(tabs).toHaveCount(2);
    await expect(tabs.nth(0)).toHaveText(m.ui.tabCall);
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
    await expect(hero.locator(".tc-rc")).toHaveAttribute("data-wf-live", "");
    await page.waitForTimeout(1500);
    expect(audio, "no recording is fetched before Listen").toEqual([]);

    await hero.getByRole("button", { name: m.ui.listen }).click();
    await expect.poll(() => playing(page)).toEqual([expect.stringMatching(new RegExp(`^/demo-audio/${lang}/heating-`))]);

    await hero.getByRole("button", { name: m.ui.pauseLabel }).click();
    await expect.poll(() => playing(page)).toEqual([]);
    await hero.getByRole("button", { name: m.ui.playLabel }).click();
    await expect.poll(() => playing(page)).toHaveLength(1);

    // The SMS conversation replaces the call, and the call's sound stops.
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => playing(page)).toEqual([]);
    await expect(hero.locator(".tc-wf-list")).toHaveCount(1);
    await expect(hero.locator(".tc-rc")).toHaveCount(0);
    await tabs.nth(1).press("ArrowLeft");
    await expect(hero.locator(".tc-rc")).toHaveCount(1);
  });
}

test("CALLDEMO-02: the simulator opens on the call, one sound at a time, and stops on every switch", async ({ page }) => {
  await trackAudio(page);
  await page.goto("/");
  const { m, hero, simTabs, sim, panel } = views(page, "en");
  const tabs = simTabs.getByRole("tab");
  await expect(tabs).toHaveText([m.sim.tabStory, m.sim.tabCall, m.sim.tabSms]);
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  const trade = (id: keyof typeof en.callDemo.scenarios) =>
    panel.getByRole("button", { name: m.scenarios[id].label, exact: true });
  await expect(trade("plumbing")).toHaveAttribute("aria-pressed", "true");

  // The simulator's sound stops the hero's.
  await hero.getByRole("button", { name: m.ui.listen }).click();
  await expect.poll(() => playing(page)).toHaveLength(1);
  await sim.scrollIntoViewIfNeeded();
  await panel.getByRole("button", { name: m.ui.listen }).click();
  await expect.poll(() => playing(page)).toEqual([expect.stringContaining("/plumbing-")]);

  // A new trade is a new call: silent again, and its dashboard ends on a result.
  await trade("heating").click();
  await expect(trade("heating")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => playing(page)).toEqual([]);
  const range = panel.locator(".tc-cd-range");
  await range.fill((await range.getAttribute("max"))!);
  const results = Object.values(m.scenarios.heating.variants).map((v) => v.result);
  await expect(panel.locator(".tc-cd-dash")).toContainText(new RegExp(results.join("|")));
  await expect(panel.locator(".tc-rc")).toHaveAttribute("data-wf-phase", "notify");

  // The SMS tab stops the sound and keeps the trade.
  await panel.getByRole("button", { name: m.ui.listen }).click();
  await expect.poll(() => playing(page)).toHaveLength(1);
  await tabs.nth(2).click();
  await expect.poll(() => playing(page)).toEqual([]);
  await expect(sim.locator('[role="tabpanel"]:not([hidden])').getByRole("button", { name: m.scenarios.heating.label, exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("CALLDEMO-03: switching language stops the sound", async ({ page }) => {
  await trackAudio(page);
  await page.goto("/");
  const { m, panel, sim } = views(page, "en");
  await sim.scrollIntoViewIfNeeded();
  await panel.getByRole("button", { name: m.ui.listen }).click();
  await expect.poll(() => playing(page)).toHaveLength(1);
  await page.getByRole("button", { name: "EN, change language" }).first().click();
  await page.locator("[data-locale-option=fr]:visible").first().click();
  await page.waitForURL(/\/fr\/?$/);
  await expect(views(page, "fr").hero).toBeVisible();
  await expect.poll(() => playing(page)).toEqual([]);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("CALLDEMO-04: with reduced motion the call waits, finished, until asked", async ({ page }) => {
    await page.goto("/");
    const phone = views(page, "en").hero.locator(".tc-rc");
    await page.waitForTimeout(1000);
    await expect(phone).not.toHaveAttribute("data-wf-live", "");
    await expect(phone).toHaveAttribute("data-wf-phase", "notify");
  });
});

test.describe("no script", () => {
  test.use({ javaScriptEnabled: false });
  test("CALLDEMO-05: without script both demonstrations show the finished call", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".tc-seg").first()).toBeHidden();
    await expect(page.locator(".tc-rc").filter({ visible: true }).first()).toHaveAttribute("data-wf-phase", "notify");
    await expect(page.locator(".tc-tabs [role=tabpanel]:not([hidden]) .tc-cd-dash").filter({ visible: true })).toHaveCount(1);
  });
});

for (const lang of ["en", "fr"] as const) {
  test(`CALLDEMO-06 ${lang}: no axe violations with the call views open`, async ({ page }) => {
    await page.goto(lang === "en" ? "/" : "/fr");
    const { sim } = views(page, lang);
    await sim.scrollIntoViewIfNeeded();
    // Settled states only: text halfway through a fade is not what anyone reads.
    await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
    const results = await new AxeBuilder({ page })
      .include(".tc-tabs")
      .include("figure")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  });
}

for (const viewport of [
  { width: 360, height: 740 },
  { width: 820, height: 1180 },
]) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport, isMobile: true, hasTouch: true });
    test(`CALLDEMO-07 ${viewport.width}px: the demonstrations fit the screen`, async ({ page }) => {
      await page.goto("/fr");
      const { hero, sim } = views(page, "fr");
      await expect(hero).toBeVisible();
      await sim.scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  });
}
