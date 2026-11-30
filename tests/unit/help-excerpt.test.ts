import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { helpExcerpt, searchHelp } from "../../src/product/support/help";

describe("help article excerpts", () => {
  it("leaves a short body unchanged", () => {
    assert.equal(helpExcerpt("Open Receptionist."), "Open Receptionist.");
  });

  it("ends a long body on a whole word with an ellipsis", () => {
    const body = `${"word ".repeat(40)}tail`;
    const out = helpExcerpt(body, 50);
    assert.ok(out.endsWith("word…"), out);
    assert.ok(out.length <= 51);
  });

  it("drops trailing punctuation before the ellipsis", () => {
    assert.equal(helpExcerpt("One two three. Four five six seven", 15), "One two three…");
  });

  it("never cuts a word in half", () => {
    const body = "Google Calendar comes with the Professional plan. We switch it on once it has been tested with your own calendar, so you cannot connect it yourself before then. Once it is on, appointments follow it.";
    const out = helpExcerpt(body);
    const head = out.replace(/…$/u, "");
    assert.ok(body.startsWith(head), out);
    assert.match(body.charAt(head.length), /[\s.,;:]/u, out);
  });

  it("every listed article gets a clean excerpt, in both languages", () => {
    for (const locale of ["en", "fr"] as const) {
      for (const article of searchHelp("", locale)) {
        assert.ok(article.excerpt.length <= 181, article.id);
        if (!article.excerpt.endsWith("…")) continue;
        assert.doesNotMatch(article.excerpt, /[\s,;:.]…$/u, article.id);
      }
    }
  });
});
