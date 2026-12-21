import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, test } from "node:test";
import en from "../../src/messages/en.json";
import fr from "../../src/messages/fr.json";
import timingFile from "../../src/components/call-demo/audio-timing.json";
import {
  claimDemoSound,
  demoSoundOwner,
  releaseDemoSound,
  stopDemoSound,
} from "../../src/components/call-demo/audio-bus";
import { scenarioCopy } from "../../src/components/call-demo/copy";
import { callDemoData } from "../../src/components/call-demo/data";
import {
  HERO_SCENARIO,
  PROFESSIONAL_CAPS,
  SCENARIOS,
  SCENARIO_IDS,
  audioKey,
  lineSpeakers,
  variantFor,
  HERO_SCENARIOS,
  heroScenarios,
} from "../../src/components/call-demo/scenarios";
import {
  buildTimeline,
  loudness,
  stateAt,
  wordsSaid,
  type AudioTiming,
} from "../../src/components/call-demo/timeline";

/**
 * The homepage call demonstrations: the words on screen, the recordings and
 * the launch flags. A demo may only show what the product really does: the
 * booking and transfer recordings play only when their launch flag is on,
 * and every script keeps to the live receptionist's own rules.
 */
const LOCALES = [
  ["en", en],
  ["fr", fr],
] as const;
const TIMING = timingFile as unknown as { envMs: number; audio: Record<string, AudioTiming> };
const FLAGS = [
  { booking: false, transfer: false },
  { booking: true, transfer: false },
  { booking: false, transfer: true },
  { booking: true, transfer: true },
];
const rawFor = (messages: typeof en | typeof fr) => (key: string) => {
  let node: unknown = messages.callDemo;
  for (const part of key.split(".")) node = (node as Record<string, unknown> | undefined)?.[part];
  if (node === undefined) throw new Error(`callDemo.${key} is missing`);
  return node;
};
const straight = (s: string) => s.replace(/[’‘]/g, "'");

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => strings(item, out));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => strings(item, out));
  return out;
}

// The fixed words the live agent speaks before a transfer (agents/receptionist/transfer.py).
const transferPy = readFileSync(new URL("../../agents/receptionist/transfer.py", import.meta.url), "utf8");
const announcementBlock = transferPy.slice(transferPy.indexOf("TRANSFER_ANNOUNCEMENTS = {"), transferPy.indexOf("}", transferPy.indexOf("TRANSFER_ANNOUNCEMENTS = {")));
function announcement(lang: "en" | "fr", emergency: boolean) {
  const key = `("${lang}", ${emergency ? "True" : "False"}):`;
  const start = announcementBlock.indexOf(key) + key.length;
  const end = announcementBlock.indexOf("\n    (", start);
  const chunk = announcementBlock.slice(start, end === -1 ? undefined : end);
  return [...chunk.matchAll(/"([^"]*)"/g)].map((m) => m[1]).join("");
}

for (const [locale, messages] of LOCALES) {
  describe(`${locale}: call demonstrations`, () => {
    for (const id of SCENARIO_IDS) {
      for (const [variant, spec] of Object.entries(SCENARIOS[id].variants)) {
        const name = `${id}/${variant}`;
        const copy = scenarioCopy(rawFor(messages), id, variant);

        test(`${name}: one message line per spoken step, nothing empty`, () => {
          assert.equal(copy.lines.length, lineSpeakers(spec).length);
          for (const text of strings(copy)) assert.ok(text.trim().length > 0 || text === copy.busy, `empty string in ${name}`);
          assert.equal(copy.actionItems.length, 3);
          assert.equal(copy.actionTitles.length, spec.action === "checks" ? 3 : 4);
          if (spec.action === "slots") assert.ok(copy.busy.length > 0);
        });

        test(`${name}: opens with the real bilingual greeting`, () => {
          assert.equal(lineSpeakers(spec)[0], "agent");
          assert.equal(copy.lines[0], `Bonjour, ici Lucie de ${copy.business}. How can I help you?`);
        });

        test(`${name}: the recording matches the script`, () => {
          const timing = TIMING.audio[audioKey(locale, id, variant)];
          assert.ok(timing, "no timing: run scripts/build-call-demo-audio.mjs");
          assert.equal(timing.steps.length, spec.steps.length);
          let last = 0;
          for (const [start, end] of timing.steps) {
            assert.ok(start >= last && end > start, `steps overlap in ${name}`);
            last = end;
          }
          assert.ok(timing.ms >= last);
          assert.ok(timing.ms >= 30_000 && timing.ms <= 60_000, `${name} lasts ${timing.ms} ms (30 to 60 s)`);
          assert.ok(Math.abs(timing.env.length - timing.ms / TIMING.envMs) <= 2);
          const file = new URL(`../../public/demo-audio/${audioKey(locale, id, variant)}.m4a`, import.meta.url);
          assert.ok(existsSync(file), `missing ${file.pathname}`);
          assert.ok(statSync(file).size < 300 * 1024, "keep each recording under 300 KB");
        });

        test(`${name}: keeps to what the receptionist can really do`, () => {
          const said = straight(copy.lines.join(" ")).toLowerCase();
          // agent-config.ts: no confirmation text or email, never "I sent it".
          assert.doesNotMatch(said, /confirmation text|texto de confirmation|text you|je vous texte|i've sent|j'ai envoyé|i have sent/);
          // No promised callback time.
          assert.doesNotMatch(said, /within (a few )?minutes|dans (les )?\d+ minutes|in \d+ minutes/);
        });
      }

      test(`${id}: the transfer announcement is the agent's own, word for word`, () => {
        const spec = SCENARIOS[id];
        const variants = Object.keys(spec.variants);
        for (const variant of variants) {
          const lines = scenarioCopy(rawFor(messages), id, variant).lines.map(straight);
          const emergency = announcement(locale, true);
          const person = announcement(locale, false);
          const transfers = variant === spec.on && spec.flag === "transfer";
          assert.equal(lines.includes(straight(emergency)), transfers && id === "plumbing", `${id}/${variant} emergency announcement`);
          assert.equal(lines.includes(straight(person)), transfers && id === "electrical", `${id}/${variant} transfer announcement`);
        }
      });
    }

    for (const flags of FLAGS) {
      const label = `booking ${flags.booking ? "on" : "off"}, transfer ${flags.transfer ? "on" : "off"}`;
      test(`${label}: shows only what the flags allow`, () => {
        for (const id of SCENARIO_IDS) {
          const variant = variantFor(id, flags);
          const spec = SCENARIOS[id].variants[variant]!;
          const unlocked = flags[SCENARIOS[id].flag];
          const pro = spec.caps.filter((cap) => PROFESSIONAL_CAPS.includes(cap));
          if (!unlocked) assert.deepEqual(pro, [], `${id}: ${pro.join(", ")} shown with its flag off`);
          const data = callDemoData(rawFor(messages), locale, id, flags);
          assert.equal(data.audioSrc, `/demo-audio/${locale}/${id}-${variant}.m4a`);
          const said = straight(data.scenario.lines.join(" ")).toLowerCase();
          if (!flags.booking) assert.doesNotMatch(said, /you're booked|c'est réservé|checking the calendar|je vérifie l'horaire/);
          if (!flags.transfer) assert.doesNotMatch(said, /i'll connect you|je vais vous transférer/);
        }
      });
    }

    test("the hero plays the booking story", () => {
      assert.equal(HERO_SCENARIO, "heating");
      assert.equal(variantFor(HERO_SCENARIO, { booking: false, transfer: true }), "request");
      assert.equal(variantFor(HERO_SCENARIO, { booking: true, transfer: false }), "booked");
    });

    test("the hero offers the transfer call only once transfer is switched on, marked Professional", () => {
      for (const booking of [false, true]) {
        const off = heroScenarios({ booking, transfer: false });
        assert.deepEqual(off.map((s) => s.id), ["heating"]);
        const on = heroScenarios({ booking, transfer: true });
        assert.deepEqual(on.map((s) => s.id), ["heating", "electrical"]);
        const transfer = on[1]!;
        assert.equal(transfer.professional, true);
        // With the flag on, the chosen recording is the one that really transfers.
        assert.equal(variantFor(transfer.id, { booking, transfer: true }), "transfer");
        assert.ok(SCENARIOS[transfer.id].variants.transfer!.caps.includes("transfer"));
      }
      assert.equal(HERO_SCENARIOS[0]!.id, HERO_SCENARIO);
      assert.equal(HERO_SCENARIOS[0]!.requires, undefined, "the default call must always be playable");
    });

    test("every hero choice has a label and the transfer call says it is starting, not done", () => {
      const ui = (messages as typeof en).callDemo.ui;
      assert.ok(ui.scenarioLabel && ui.professionalOnly);
      for (const s of HERO_SCENARIOS) assert.ok(ui.scenarios[s.label], s.label);
      const data = callDemoData(rawFor(messages), locale, "electrical", { booking: false, transfer: true });
      const announce = straight(data.scenario.lines[6]!).toLowerCase();
      assert.match(announce, /transferring you now|je vous transfère maintenant/);
      assert.doesNotMatch(announce, /you are (now )?connected|vous êtes (maintenant )?en ligne/);
    });
  });
}

describe("call timeline", () => {
  for (const id of SCENARIO_IDS) {
    for (const [variant, spec] of Object.entries(SCENARIOS[id].variants)) {
      const timing = TIMING.audio[audioKey("en", id, variant)]!;
      const tl = buildTimeline(spec, timing, TIMING.envMs);

      test(`${id}/${variant}: rings, talks, ends, summarises, and only moves forward`, () => {
        assert.equal(stateAt(tl, 0).stage, "ring");
        assert.equal(stateAt(tl, tl.answerAt + 1).stage, "answer");
        assert.equal(stateAt(tl, tl.talkAt + 1).stage, "talk");
        assert.equal(stateAt(tl, tl.endedAt + 1).stage, "ended");
        const end = stateAt(tl, tl.total);
        assert.equal(end.stage, "summary");
        assert.equal(end.caps, spec.caps.length);
        assert.equal(end.fields, 5);
        assert.equal(end.phase, "notify");
        let prev = stateAt(tl, 0);
        for (let t = 0; t <= tl.total; t += 100) {
          const s = stateAt(tl, t);
          assert.ok(s.fields >= prev.fields && s.caps >= prev.caps && s.line >= prev.line, `went back at ${t} ms`);
          if (s.card === prev.card) assert.ok(s.action >= prev.action);
          prev = s;
        }
      });

      test(`${id}/${variant}: the speaker shown is the one in the recording`, () => {
        tl.lines.forEach(([start, end], index) => {
          assert.equal(stateAt(tl, (start + end) / 2).speaking, tl.speakers[index]);
        });
        // Averaged over each line (a single sample can fall on a breath).
        const mean = (a: number, b: number) => {
          let sum = 0;
          let n = 0;
          for (let t = a; t < b; t += 50, n++) sum += loudness(tl, t);
          return n ? sum / n : 0;
        };
        const speech = tl.lines.reduce((sum, [s, e]) => sum + mean(s, e), 0) / tl.lines.length;
        // (The ringback before the answer is loud too, but the bars move only once the call is talking.)
        const between = mean(tl.lines[0]![1] + 60, tl.lines[1]![0] - 60);
        assert.ok(speech > 0.3, `the waveform is loud where people speak (${speech.toFixed(2)})`);
        assert.ok(between < speech / 3, `and quiet between turns (${between.toFixed(2)})`);
      });

      test(`${id}/${variant}: urgency, hold and connection only where they happen`, () => {
        const seen = { urgent: false, hold: false, connected: false };
        for (let t = 0; t <= tl.total; t += 100) {
          const s = stateAt(tl, t);
          seen.urgent ||= s.urgent;
          seen.hold ||= s.hold;
          seen.connected ||= s.connected;
        }
        assert.equal(seen.urgent, id === "plumbing");
        const transfers = spec.action === "transfer";
        assert.equal(seen.hold, transfers);
        assert.equal(seen.connected, transfers);
      });
    }
  }

  test("words are revealed as they are said", () => {
    const text = "Tomorrow morning is full.";
    assert.equal(wordsSaid(text, [1000, 2000], 900), 0);
    assert.equal(wordsSaid(text, [1000, 2000], 2000), 4);
    let prev = 0;
    for (let t = 1000; t <= 2000; t += 50) {
      const said = wordsSaid(text, [1000, 2000], t);
      assert.ok(said >= prev);
      prev = said;
    }
  });
});

describe("one call with sound at a time", () => {
  test("turning one demo's sound on stops the other", () => {
    const hero = Symbol("hero");
    const sim = Symbol("sim");
    let heroStopped = 0;
    claimDemoSound(hero, () => heroStopped++);
    claimDemoSound(sim, () => {});
    assert.equal(heroStopped, 1);
    assert.equal(demoSoundOwner(), sim);
    releaseDemoSound(hero);
    assert.equal(demoSoundOwner(), sim, "a former owner cannot release the current one");
    let simStopped = 0;
    claimDemoSound(sim, () => simStopped++);
    stopDemoSound();
    assert.equal(simStopped, 1);
    assert.equal(demoSoundOwner(), null);
  });
});
