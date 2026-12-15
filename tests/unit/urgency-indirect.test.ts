import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reportedUrgency } from "../../src/product/receptionist/agent-calls";
import { classifyUrgency, statedUrgency } from "../../src/product/missed-call/urgency";

const level = (text: string) => statedUrgency(text)?.level ?? null;

describe("urgency the caller states, directly or not", () => {
  it("recognizes indirect urgency in English and French", () => {
    for (const said of [
      "It's sort of urgent.",
      "It's somewhat urgent.",
      "I need someone as soon as possible.",
      "Can you come ASAP",
      "C'est quand même urgent.",
      "J'aurais besoin de quelqu'un rapidement.",
      "Le plus vite possible svp",
      "Ça presse un peu",
    ]) {
      assert.equal(level(said), "priority", said);
    }
  });

  it("reads 'not urgent' and 'not an emergency' as it can wait", () => {
    for (const said of [
      "It's not urgent",
      "No rush at all",
      "Ce n'est pas urgent",
      "C'est pas pressé",
      "Ça peut attendre",
      "Ce n'est pas une urgence",
    ]) {
      assert.equal(level(said), "routine", said);
    }
    assert.equal(level("Not an emergency, but I need someone today"), "priority");
  });

  it("does not see urgency in ordinary words", () => {
    for (const said of ["Parlez moins rapidement", "I'd like a quote", "Mardi matin", ""]) {
      assert.equal(level(said), null, said);
    }
  });

  it("raises a missed-call text to priority, and leaves danger to the critical triggers", () => {
    const sortOf = classifyUrgency({ issueDescription: "it's sort of urgent, my sink is clogged", rubric: [] });
    assert.equal(sortOf.classification.level, "priority");
    assert.equal(sortOf.classification.source, "caller_stated");
    const gas = classifyUrgency({ issueDescription: "I smell gas, it's sort of urgent", rubric: [] });
    assert.equal(gas.classification.level, "critical");
  });
});

describe("urgency reported by the voice agent", () => {
  it("maps urgent to priority with the caller's reason, and not urgent to routine", () => {
    const u = reportedUrgency(undefined, { urgency: { level: "urgent", reason: "C'est quand même urgent" } }, []);
    assert.equal(u?.level, "priority");
    assert.equal(u?.reason, "C'est quand même urgent");
    assert.equal(reportedUrgency(undefined, { urgency: { level: "not_urgent" } }, [])?.level, "routine");
  });

  it("reads the caller's lines when an older agent sends no level; a later statement wins", () => {
    const u = reportedUrgency(undefined, {}, ["Bonjour", "J'aurais besoin de quelqu'un rapidement", "Oui c'est urgent"]);
    assert.equal(u?.level, "priority");
    assert.equal(u?.reason, "J'aurais besoin de quelqu'un rapidement", "the first words that justified it");
    const later = reportedUrgency(undefined, {}, ["c'est urgent", "finalement ce n'est pas urgent"]);
    assert.equal(later?.level, "routine");
  });

  it("never invents urgency and never lowers an emergency", () => {
    assert.equal(reportedUrgency(undefined, {}, ["J'ai un robinet qui fuit"]), undefined);
    const emergency = reportedUrgency(undefined, { emergency: true }, []);
    assert.equal(emergency?.level, "critical");
    const kept = reportedUrgency(emergency, { urgency: { level: "not_urgent" } }, []);
    assert.equal(kept?.level, "critical");
  });
});
