import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import en from "../../src/messages/en.json";
import fr from "../../src/messages/fr.json";

/**
 * The home hero (TradeCatchProductPreview) resolves every string on the
 * server. check:i18n only compares EN with FR, so a key missing from both
 * ships as a raw "productPreview.x" on the page. The call itself is covered
 * by call-demo.test.ts; this file covers the frame and the SMS phone.
 */
const LOCALES = [
  ["en", en],
  ["fr", fr],
] as const;

const wrapper = readFileSync(
  new URL("../../src/components/ui/tradecatch-product-preview.tsx", import.meta.url),
  "utf8",
);
const wrapperKeys = [...wrapper.matchAll(/\bt\("([A-Za-z0-9.]+)"\)/g)].map((m) => m[1]!);

for (const [locale, messages] of LOCALES) {
  describe(`${locale}: hero phones`, () => {
    test("every productPreview string the frame and the SMS phone use exists", () => {
      assert.ok(wrapperKeys.length >= 40, `found only ${wrapperKeys.length} keys`);
      const block = messages.productPreview as Record<string, unknown>;
      for (const key of wrapperKeys) {
        assert.equal(typeof block[key], "string", `productPreview.${key} is missing`);
        assert.notEqual(block[key], "", `productPreview.${key} is empty`);
      }
    });
  });
}

test("the home page shows booking and transfer only by their launch flags", () => {
  const page = readFileSync(new URL("../../src/app/[locale]/page.tsx", import.meta.url), "utf8");
  assert.match(page, /showScheduling=\{schedulingVerified\(\)\}/);
  // The transfer call (Professional only) appears only once the operator has
  // switched live transfer on; never from a constant or a client value.
  assert.match(page, /showTransfer=\{launchFlagEnabled\("callTransfer"\)\}/);
  assert.doesNotMatch(page, /showTransfer=\{true\}/);
});

test("the hero offers the phone call first and the SMS conversation second", () => {
  assert.match(wrapper, /tabs=\{\[ui\.tabCall, ui\.tabSms\]\}/);
  assert.match(wrapper, /booking: showScheduling,\s*transfer: showTransfer/);
});
