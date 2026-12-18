import assert from "node:assert/strict";
import { describe, it } from "node:test";
import en from "../../src/messages/en.json";
import fr from "../../src/messages/fr.json";
import {
  LAUNCH_COPY,
  applyOverrides,
  withLaunchCopy,
} from "../../src/i18n/launch-messages";

const at = (messages: unknown, path: string) =>
  path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], messages);

const ON = { LAUNCH_ENABLE_CALL_TRANSFER: "1" };
const NO_TRANSFER =
  /does not transfer|never transfer|are never transferred|Call transfer, voice cloning|Transfer calls to a person|ne transfère pas|ne transfère jamais|jamais transférés|transfert d’appels, le clonage|Transférer les appels à une personne/i;

describe("copy that follows a launch flag", () => {
  for (const [flag, copy] of Object.entries(LAUNCH_COPY)) {
    it(`${flag}: replaces existing messages, the same ones in French and English`, () => {
      assert.ok(copy);
      assert.deepEqual(Object.keys(copy.fr).sort(), Object.keys(copy.en).sort());
      for (const [lang, base] of [["en", en], ["fr", fr]] as const) {
        for (const [path, value] of Object.entries(copy[lang])) {
          const old = at(base, path);
          assert.notEqual(old, undefined, `${lang} ${path} does not exist`);
          assert.equal(Array.isArray(old), Array.isArray(value), `${lang} ${path} shape`);
          const text = JSON.stringify(value);
          assert.doesNotMatch(text, /\bAI receptionist\b|\bréceptionniste IA\b|\u2014/i, `${lang} ${path}`);
        }
      }
    });
  }

  it("leaves the catalog untouched while transfer is off", () => {
    assert.equal(withLaunchCopy(en, "en", {}), en);
    assert.equal(at(withLaunchCopy(fr, "fr", {}), "faq.items.2.a"), at(fr, "faq.items.2.a"));
  });

  it("removes every public 'no transfer' statement once transfer is on", () => {
    for (const [lang, base] of [["en", en], ["fr", fr]] as const) {
      const on = withLaunchCopy(base, lang, ON);
      for (const path of Object.keys(LAUNCH_COPY.callTransfer![lang])) {
        assert.doesNotMatch(JSON.stringify(at(on, path)), NO_TRANSFER, `${lang} ${path}`);
      }
      // Everything else, and the base catalog itself, is unchanged.
      assert.equal(at(on, "faq.items.2.q"), at(base, "faq.items.2.q"));
      assert.match(JSON.stringify(at(base, "faq.items.2.a")), NO_TRANSFER);
    }
  });

  it("refuses an override that points at nothing", () => {
    assert.throws(() => applyOverrides(en, { "faq.items.99.a": "x" }), /missing message/);
  });
});
