import assert from "node:assert/strict";
import { test } from "node:test";
import en from "../../src/messages/en.json";
import fr from "../../src/messages/fr.json";

/**
 * The home page's before/after cards and call-flow diagram pair their strings
 * by position: a recovered timeline per leak card, a packet label per system
 * step. A missing or extra entry would silently show the wrong line, so the
 * shapes are pinned here in both languages.
 */
for (const [locale, messages] of [
  ["en", en],
  ["fr", fr],
] as const) {
  const home = messages.home;

  test(`${locale}: one recovered timeline of three lines per leak card`, () => {
    assert.equal(home.lossRecovery.saved.length, home.leaks.cards.length);
    for (const lines of home.lossRecovery.saved) {
      assert.equal(lines.length, 3);
      for (const line of lines) assert.ok(line.trim());
    }
  });

  test(`${locale}: one packet label per system step, three nodes`, () => {
    assert.equal(home.signalFlow.packets.length, home.system.steps.length);
    assert.equal(home.signalFlow.nodes.length, 3);
  });

}
