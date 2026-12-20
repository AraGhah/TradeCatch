import { test as base, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { freshIp } from "./support/admin-session";

/**
 * Voice mode of the website demo. Headless Chromium has no microphone and no
 * speech engine, so the browser's speech APIs are replaced by stubs; the page
 * code under test (hands-free loop, failures, language, privacy copy) is real.
 */

declare global {
  interface Window {
    __heard: string[];
    __spoken: { text: string; lang: string }[];
    __recognitionLangs: string[];
    __micError: string | null;
  }
}

const test = base.extend({
  extraHTTPHeaders: async ({}, provide) => {
    // The demo endpoint enforces its own per-client limit in browser tests.
    await provide({ "x-forwarded-for": freshIp() });
  },
});

// These tests exercise the conversation, not the entrance animation. Keeping
// the controls stationary avoids racing scroll-triggered transitions on CI.
test.use({ reducedMotion: "reduce" });

async function stubSpeech(page: Page, options: { supported?: boolean } = {}) {
  await page.addInitScript(
    ({ supported }) => {
      window.__heard = [];
      window.__spoken = [];
      window.__recognitionLangs = [];
      window.__micError = null;

      if (!supported) {
        for (const key of ["SpeechRecognition", "webkitSpeechRecognition"]) {
          Object.defineProperty(window, key, {
            value: undefined,
            configurable: true,
          });
        }
        return;
      }

      type Handler = ((event: unknown) => void) | null;
      class FakeRecognition {
        lang = "";
        continuous = false;
        interimResults = false;
        maxAlternatives = 1;
        onresult: Handler = null;
        onerror: Handler = null;
        onend: Handler = null;
        private stopped = false;
        start() {
          window.__recognitionLangs.push(this.lang);
          setTimeout(() => {
            if (this.stopped) return;
            if (window.__micError) {
              this.onerror?.({ error: window.__micError });
              this.onend?.(null);
              return;
            }
            const text = window.__heard.shift();
            if (!text) {
              this.onerror?.({ error: "no-speech" });
              this.onend?.(null);
              return;
            }
            this.onresult?.({
              results: [Object.assign([{ transcript: text }], { isFinal: true })],
            });
            this.onend?.(null);
          }, 30);
        }
        stop() {}
        abort() {
          this.stopped = true;
        }
      }
      for (const key of ["SpeechRecognition", "webkitSpeechRecognition"]) {
        Object.defineProperty(window, key, {
          value: FakeRecognition,
          configurable: true,
        });
      }

      class FakeUtterance {
        text: string;
        lang = "";
        voice: unknown = null;
        rate = 1;
        volume = 1;
        onend: Handler = null;
        onerror: Handler = null;
        constructor(text: string) {
          this.text = text;
        }
      }
      Object.defineProperty(window, "SpeechSynthesisUtterance", {
        value: FakeUtterance,
        configurable: true,
      });
      Object.defineProperty(window, "speechSynthesis", {
        configurable: true,
        value: {
          getVoices: () => [],
          cancel() {},
          speak(utterance: FakeUtterance) {
            // The silent priming utterance is not part of the conversation.
            if (utterance.text.trim()) {
              window.__spoken.push({ text: utterance.text, lang: utterance.lang });
            }
            setTimeout(() => utterance.onend?.(null), 5);
          },
        },
      });
    },
    { supported: options.supported ?? true },
  );
}

async function demoSection(page: Page, path: string) {
  await page.goto(path);
  // The fixed consent banner can intercept clicks on the taller French demo.
  const reject = page.getByRole("button", {
    name: path.startsWith("/fr/") ? "Refuser les non essentiels" : "Reject non-essential",
    exact: true,
  });
  await reject.click();
  await expect(reject).toBeHidden();

  const section = page.locator("#try-it");
  await section.scrollIntoViewIfNeeded();
  await expect(section).toBeVisible();
  await expect(section.getByRole("group").getByRole("button").first()).toBeEnabled();
  return section;
}

async function startCall(page: Page, name: RegExp) {
  const button = page.locator("#try-it").getByRole("button", { name });
  // Distinguish a lost activation from an HTTP failure or a later voice turn.
  // This is the real demo endpoint, not a mocked response.
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) =>
        new URL(res.url()).pathname === "/api/receptionist/demo" &&
        res.request().method() === "POST" &&
        res.request().postDataJSON()?.action === "start",
    ),
    button.click(),
  ]);
  expect(response.ok(), `Demo start returned HTTP ${response.status()}`).toBe(true);
}

const spoken = (page: Page) =>
  page.evaluate(() => window.__spoken.map((s) => s.text).join(" | "));

test.describe("receptionist demo: speak with your voice", () => {
  test("the scenario cannot start until hydration enables the controls", async ({ page }) => {
    await stubSpeech(page);
    // Delay Next's client scripts, not the HTML or the real demo endpoint.
    // A cold browser must never offer a clickable but unhydrated call button.
    let releaseScripts!: () => void;
    const scriptsReady = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route("**/_next/static/**/*.js*", async (route) => {
      await scriptsReady;
      await route.continue();
    });
    const scenario = page.locator("#try-it").getByRole("button", {
      name: /Pendant les heures d.ouverture/,
    });
    try {
      await page.goto("/fr/receptionniste", { waitUntil: "commit" });
      await expect(scenario).toBeDisabled();
    } finally {
      releaseScripts();
    }
    await expect(scenario).toBeEnabled({ timeout: 15_000 });
    await startCall(page, /Pendant les heures d.ouverture/);
    await expect(page.locator("#try-it").getByRole("log")).toContainText("Plomberie Nord (démo)");
  });

  test("English: the receptionist greets out loud and listens for each answer", async ({
    page,
  }) => {
    await stubSpeech(page);
    const section = await demoSection(page, "/receptionist");

    await expect(section.getByRole("radio", { name: "Speak" })).toBeChecked();
    await expect(section.getByText(/never audio/i)).toBeVisible();

    await page.evaluate(() => {
      window.__heard.push(
        "my kitchen sink is leaking since yesterday",
        "My name is Marie Tremblay",
      );
    });
    await startCall(page, /During business hours/);

    const log = section.getByRole("log");
    await expect(log).toContainText("Nord Plumbing (demo)");
    // What the stubbed microphone "heard" becomes the caller's line.
    await expect(log).toContainText("my kitchen sink is leaking since yesterday");
    await expect(log).toContainText("Can I get your name, please?");
    await expect(log).toContainText(
      "What's the address where you need the service, Marie Tremblay?",
    );

    // The receptionist's lines were spoken, in the caller's language.
    await expect.poll(() => spoken(page)).toContain("Nord Plumbing (demo)");
    await expect
      .poll(() => spoken(page))
      .toContain("Can I get your name, please?");
    const langs = await page.evaluate(() => [
      ...window.__spoken.map((s) => s.lang),
      ...window.__recognitionLangs,
    ]);
    expect(new Set(langs)).toEqual(new Set(["en-CA"]));

    // Nobody answers the address question: it retries once, then hands control
    // back with a clear message instead of listening forever.
    await expect(section.getByRole("status")).toContainText("didn't hear anything");
    const micButton = section.getByRole("button", { name: "Start speaking" });
    await expect(micButton).toHaveAttribute("aria-pressed", "false");

    // The microphone button resumes the conversation.
    await page.evaluate(() => {
      window.__heard.push("123 Saint-Denis Street, Montréal");
    });
    await micButton.click();
    await expect(log).toContainText("123 Saint-Denis Street, Montréal");
  });

  test("a blocked microphone explains itself and typing still works", async ({
    page,
  }) => {
    await stubSpeech(page);
    const section = await demoSection(page, "/receptionist");
    await page.evaluate(() => {
      window.__micError = "not-allowed";
    });

    await startCall(page, /During business hours/);
    await expect(section.getByRole("status").filter({ hasText: "The microphone is blocked" })).toBeVisible();
    await expect(
      section.getByRole("button", { name: "Start speaking" }),
    ).toHaveAttribute("aria-pressed", "false");

    await section.getByRole("button", { name: /leaking since yesterday/i }).click();
    await expect(section.getByRole("log")).toContainText(
      "Can I get your name, please?",
    );
  });

  test("Type mode stays silent until replies are switched on", async ({ page }) => {
    await stubSpeech(page);
    const section = await demoSection(page, "/receptionist");

    await section.locator("label", { hasText: /^Type$/ }).click();
    await expect(section.getByRole("radio", { name: "Type" })).toBeChecked();
    await startCall(page, /During business hours/);
    const log = section.getByRole("log");
    await expect(log).toContainText("Nord Plumbing (demo)");

    await section.getByRole("button", { name: /leaking since yesterday/i }).click();
    await expect(log).toContainText("Can I get your name, please?");
    expect(await spoken(page)).toBe("");
    expect(await page.evaluate(() => window.__recognitionLangs.length)).toBe(0);

    await section.getByLabel("Read replies aloud").check();
    await section.getByLabel("What the caller says").fill("My name is Marie Tremblay");
    await section.getByRole("button", { name: "Send" }).click();
    await expect(log).toContainText(
      "What's the address where you need the service, Marie Tremblay?",
    );
    await expect
      .poll(() => spoken(page))
      .toContain("What's the address where you need the service, Marie Tremblay?");
    // Typing never opens the microphone.
    expect(await page.evaluate(() => window.__recognitionLangs.length)).toBe(0);
  });

  test("an emergency is spoken with the 9-1-1 advice, and the call carries on to take the details", async ({
    page,
  }) => {
    await stubSpeech(page);
    const section = await demoSection(page, "/receptionist");
    await page.evaluate(() => {
      window.__heard.push("I smell gas in my house");
    });
    await startCall(page, /During business hours/);

    // The receptionist tells the caller to dial 9-1-1, out loud and in the log.
    await expect.poll(() => spoken(page)).toContain("9-1-1");
    await expect(section.getByRole("log")).toContainText("9-1-1");
    // It never claims to transfer or bridge the call, and it keeps taking the details.
    await expect(section.getByRole("log")).not.toContainText(/transfer|bridg/i);
    await expect(section.getByText("The call has ended.")).toHaveCount(0);
  });

  test("Québec French uses fr-CA for listening and speaking", async ({ page }) => {
    await stubSpeech(page);
    const section = await demoSection(page, "/fr/receptionniste");
    await expect(section.getByRole("radio", { name: "Parler" })).toBeChecked();

    await page.evaluate(() => {
      window.__heard.push("j'ai un évier qui coule depuis hier");
    });
    await startCall(page, /Pendant les heures d.ouverture/);
    const log = section.getByRole("log");
    await expect(log).toContainText("j'ai un évier qui coule depuis hier");
    await expect(log).toContainText("votre nom");

    const langs = await page.evaluate(() => [
      ...window.__spoken.map((s) => s.lang),
      ...window.__recognitionLangs,
    ]);
    expect(langs.length).toBeGreaterThan(2);
    expect(new Set(langs)).toEqual(new Set(["fr-CA"]));
  });

  test("a browser without speech recognition says so and still works by typing", async ({
    page,
  }) => {
    await stubSpeech(page, { supported: false });
    const section = await demoSection(page, "/receptionist");
    await expect(section.getByText(/Voice is not available in this browser/)).toBeVisible();
    await expect(section.getByRole("radio")).toHaveCount(0);

    await startCall(page, /During business hours/);
    await expect(section.getByRole("button", { name: "Start speaking" })).toHaveCount(0);
    await section.getByRole("button", { name: /leaking since yesterday/i }).click();
    await expect(section.getByRole("log")).toContainText(
      "Can I get your name, please?",
    );
  });

  for (const path of ["/receptionist", "/fr/receptionniste"]) {
    test(`${path} voice controls have no WCAG A/AA violations`, async ({ page }) => {
      await stubSpeech(page);
      const section = await demoSection(page, path);
      const french = path.startsWith("/fr/");
      await expect(
        section.getByRole("radio", { name: french ? "Parler" : "Speak" }),
      ).toBeChecked();
      const analyze = async () => {
        const results = await new AxeBuilder({ page })
          .include("#try-it")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(
          results.violations,
          results.violations
            .map((v) => `${v.id}: ${v.help} (${v.nodes.length} node(s))`)
            .join("\n"),
        ).toEqual([]);
      };
      await analyze();
      const startResponse = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/receptionist/demo" &&
          response.request().method() === "POST" &&
          response.request().postDataJSON()?.action === "start",
      );
      // Exercise keyboard activation after the idle accessibility scan.
      await section
        .getByRole("button", {
          name: french ? /^Pendant les heures d.ouverture/ : /^During business hours/,
        })
        .press("Enter");
      const response = await startResponse;
      expect(response.ok(), `Demo start returned HTTP ${response.status()}`).toBe(true);
      await expect(section.getByRole("log")).toContainText(
        french ? "Plomberie Nord (démo)" : "Nord Plumbing (demo)",
      );
      await analyze();
    });
  }
});
