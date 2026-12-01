import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractCallDetails } from "../../src/product/receptionist/call-details";
import { cleanTranscript } from "../../src/product/receptionist/transcript-cleanup";

describe("transcript clean-up (ported from Handy, MIT)", () => {
  it("removes fillers, keeping the words around them", () => {
    assert.equal(cleanTranscript("My name is um John Smith", "en"), "My name is John Smith");
    assert.equal(cleanTranscript("my name is uh uh John Smith", "en"), "my name is John Smith");
    assert.equal(cleanTranscript("Je m'appelle euh Jean Tremblay", "fr"), "Je m'appelle Jean Tremblay");
    assert.equal(cleanTranscript("c'est au heu, 45 rue Saint-Denis", "fr"), "c'est au 45 rue Saint-Denis");
  });

  it("hands a sentence's capital to the word after a removed filler", () => {
    assert.equal(cleanTranscript("Euh, je m'appelle Jean", "fr"), "Je m'appelle Jean");
    assert.equal(cleanTranscript("Yes. Um, the sink leaks.", "en"), "Yes. The sink leaks.");
  });

  it("removes language-specific fillers only when the language is known", () => {
    assert.equal(cleanTranscript("um hmm the sink", undefined), "um the sink");
    assert.equal(cleanTranscript("um hmm the sink", "en"), "the sink");
    // "eh" is an English filler, not removed from a French call.
    assert.equal(cleanTranscript("eh bien, c'est urgent", "fr"), "eh bien, c'est urgent");
  });

  it("collapses three or more repeats but keeps two (they can mean something)", () => {
    assert.equal(cleanTranscript("45 rue rue rue Saint-Denis", "fr"), "45 rue Saint-Denis");
    assert.equal(cleanTranscript("c'est très très urgent", "fr"), "c'est très très urgent");
    assert.equal(cleanTranscript("4 4 4 Main", "en"), "4 4 4 Main", "digits are never collapsed");
  });

  it("never cuts a word, an email or a domain that contains a filler", () => {
    for (const text of ["umbrella", "hummus at home", "write to um@site.ca", "see hm.ca", "Ahmed", "thumb"]) {
      assert.equal(cleanTranscript(text, "en"), text);
    }
    assert.equal(cleanTranscript("Heureux de vous parler", "fr"), "Heureux de vous parler");
  });
});

describe("details read from a spoken transcript", () => {
  const name = (text: string, language: "fr" | "en") => extractCallDetails(text, language).callerName;
  it("a filler is no longer saved as part of the caller's name", () => {
    assert.equal(name("Je m'appelle euh Jean Tremblay", "fr"), "Jean Tremblay");
    assert.equal(name("My name is um John Smith", "en"), "John Smith");
    assert.equal(name("my name is uh uh John Smith", "en"), "John Smith");
  });
  it("a stuttered street still gives the address", () => {
    assert.equal(extractCallDetails("c'est au 45 rue rue rue Saint-Denis", "fr").serviceAddress, "45 rue Saint-Denis");
  });
  it("an email that starts with a filler survives", () => {
    assert.equal(extractCallDetails("my email is um@site.ca", "en").email, "um@site.ca");
  });
});
