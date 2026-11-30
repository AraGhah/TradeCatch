#!/usr/bin/env node
/**
 * Builds the homepage call demonstrations' audio from the scripts on screen.
 *
 *   node --env-file=<path to .env.local> scripts/build-call-demo-audio.mjs [--only en/heating-booked] [--verify]
 *
 * For every locale, trade and recording (src/components/call-demo/scenarios.ts)
 * this:
 *   1. speaks each line of the `callDemo` messages with OpenAI text-to-speech:
 *      the receptionist with `marin`, the voice the live receptionist uses by
 *      default, and every customer and owner with a voice of their own. The
 *      opening line is split, as on a real call: the French welcome in the
 *      French voice, "How can I help you?" in English. Lines are cached in
 *      .artifacts/call-demo/tts by voice, direction and text;
 *   2. lays the lines out with natural pauses, after a short ring, with a quiet
 *      line during a transfer's hold (no music);
 *   3. band-limits the mix to a telephone line (300 to 3400 Hz), evens the
 *      levels and writes public/demo-audio/<locale>/<trade>-<recording>.m4a;
 *   4. writes src/components/call-demo/audio-timing.json: where every step
 *      starts and ends, and a loudness curve that drives the waveform, so the
 *      captions, the waveform and the dashboard can never drift from the audio.
 *
 * --verify transcribes each file back (gpt-4o-transcribe) and prints how far
 * the words heard are from the script, to catch a mispronounced or dropped
 * line. Listening is still needed: a transcript cannot judge how natural a
 * voice sounds.
 *
 * Nothing here touches the live receptionist, a phone number or a calendar.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = path.join(ROOT, ".artifacts", "call-demo", "tts");
const OUT_DIR = path.join(ROOT, "public", "demo-audio");
const TIMING = path.join(ROOT, "src", "components", "call-demo", "audio-timing.json");
const RATE = 16000;
const ENV_MS = 50;
const TTS_MODEL = "gpt-4o-mini-tts";
const STT_MODEL = "gpt-4o-transcribe";

const { SCENARIOS, SCENARIO_IDS, RING_MS, ANSWER_MS, audioKey, lineSpeakers } = await import(
  pathToFileURL(path.join(ROOT, "src", "components", "call-demo", "scenarios.ts")).href
);

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const verify = args.includes("--verify");
const key = process.env.OPENAI_API_KEY;
if (!key) {
  console.error("OPENAI_API_KEY is not set (run with --env-file=<path to .env.local>).");
  process.exit(1);
}

const FFMPEG = (() => {
  if (spawnSync("ffmpeg", ["-version"]).status === 0) return "ffmpeg";
  const local = path.join(ROOT, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
  if (fs.existsSync(local)) return local;
  throw new Error("ffmpeg not found");
})();

// ── Voices ───────────────────────────────────────────────────────────────────
const ACCENT = {
  en: "Accent: natural North American English.",
  fr: "Language: Canadian French. Accent: natural Québécois French from Montreal, with Québec pronunciation, vowels and rhythm; never European French.",
};
const PHONE =
  "This is a real phone call: natural, conversational pacing with small natural hesitations, never robotic, never like an announcer.";
const AGENT = {
  voice: "marin",
  persona:
    "Voice: Lucie, a warm, friendly and professional receptionist answering the phone for a small home-services company. Delivery: calm, unhurried but efficient, kind; not salesy, no exaggerated cheerfulness.",
};
const PEOPLE = {
  heating: {
    caller: {
      voice: "ash",
      persona:
        "Voice: Sam, a homeowner in his forties calling a heating contractor about a noisy furnace. Delivery: casual, friendly, a little concerned, everyday speech.",
    },
  },
  plumbing: {
    caller: {
      voice: "coral",
      persona:
        "Voice: Julie, a homeowner calling a plumber right after a pipe burst in her kitchen. Delivery: stressed and hurried at first, slightly out of breath, then relieved at the end. Natural, not theatrical.",
    },
    owner: {
      voice: "cedar",
      persona:
        "Voice: Éric, an on-call plumber picking up an urgent transferred call. Delivery: calm, reassuring, efficient.",
    },
  },
  electrical: {
    caller: {
      voice: "echo",
      persona: "Voice: David, a calm homeowner following up on a quote. Delivery: polite, relaxed, everyday speech.",
    },
    owner: {
      voice: "onyx",
      persona:
        "Voice: Marc, the owner of a small electrical company, picking up a transferred call. Delivery: friendly, confident, relaxed.",
    },
  },
};

/** What the voice reads, when it differs from the caption. */
function spoken(text, lang) {
  // A civic number in words: read as digits, "118, avenue" came out as "1118".
  if (lang === "fr") return text.replace(/(\d+) h\b/g, "$1 heures").replace(/\b118,/g, "cent dix-huit,");
  return text;
}

// ── Text to speech, cached ───────────────────────────────────────────────────
async function tts(text, voice, instructions) {
  fs.mkdirSync(CACHE, { recursive: true });
  const id = createHash("sha256").update(JSON.stringify([TTS_MODEL, voice, instructions, text])).digest("hex").slice(0, 24);
  const file = path.join(CACHE, `${id}.wav`);
  if (fs.existsSync(file)) return file;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: TTS_MODEL, voice, input: text, instructions, response_format: "wav" }),
    });
    if (res.ok) {
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      return file;
    }
    const body = (await res.text()).slice(0, 200);
    if (attempt >= 4 || (res.status < 500 && res.status !== 429)) throw new Error(`TTS ${res.status}: ${body}`);
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
}

/** A clip as mono 16 kHz floats, with its leading and trailing silence trimmed. */
function decode(file) {
  const trim =
    "silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.02," +
    "areverse,silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.08,areverse";
  const raw = execFileSync(FFMPEG, ["-v", "error", "-i", file, "-af", trim, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], {
    maxBuffer: 1 << 28,
  });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4).slice();
}

/** Every speaker at the same speaking level (about -20 dBFS RMS over voiced audio). */
function level(clip) {
  let sum = 0;
  let n = 0;
  for (const s of clip) if (Math.abs(s) > 0.01) {
    sum += s * s;
    n++;
  }
  const rms = Math.sqrt(sum / Math.max(1, n));
  let gain = rms > 0 ? 0.1 / rms : 1;
  let peak = 0;
  for (const s of clip) peak = Math.max(peak, Math.abs(s));
  if (peak * gain > 0.9) gain = 0.9 / peak;
  return clip.map((s) => s * gain);
}

const ms = (n) => Math.round((n / RATE) * 1000);
const samples = (millis) => Math.round((millis / 1000) * RATE);

/** North American ringback (440 + 480 Hz), soft, with short fades. */
function ring(millis) {
  const n = samples(millis);
  const fade = samples(30);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / fade, (n - i) / fade);
    out[i] = 0.035 * env * (Math.sin((2 * Math.PI * 440 * i) / RATE) + Math.sin((2 * Math.PI * 480 * i) / RATE));
  }
  return out;
}

/** The quiet of an open line (hold), never silence that sounds like a dropout. */
function line(millis, seed) {
  const n = samples(millis);
  const out = new Float32Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = ((x / 0x7fffffff) * 2 - 1) * 0.0025;
  }
  return out;
}

/** Turn-taking pauses, varied the way people vary them. */
const TURN_GAPS = [390, 470, 350, 540, 420, 330, 500, 380];
function gapBefore(index, prev, who) {
  if (prev === null) return 0;
  return prev === who ? 320 : TURN_GAPS[index % TURN_GAPS.length];
}

async function lineAudio(text, who, lang, scenario, bilingual) {
  const person = who === "agent" ? AGENT : PEOPLE[scenario][who];
  const instructions = (accent) => `${person.persona} ${accent} ${PHONE}`;
  if (bilingual) {
    // "Bonjour, ici Lucie de …." in French, then the question in English.
    const cut = text.indexOf(". ") + 1;
    const fr = level(decode(await tts(text.slice(0, cut).trim(), person.voice, instructions(ACCENT.fr))));
    const en = level(decode(await tts(text.slice(cut).trim(), person.voice, instructions(ACCENT.en))));
    return concat([fr, new Float32Array(samples(260)), en]);
  }
  return level(decode(await tts(spoken(text, lang), person.voice, instructions(ACCENT[lang]))));
}

function concat(parts) {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Telephone band, gentle compression; same length in, same length out. */
function phoneLine(mix) {
  const input = Buffer.from(mix.buffer, mix.byteOffset, mix.byteLength);
  const out = execFileSync(
    FFMPEG,
    [
      "-v", "error", "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "-",
      "-af", "highpass=f=300:poles=2,lowpass=f=3400:poles=2,acompressor=threshold=0.12:ratio=2.5:attack=6:release=90:makeup=1.4,alimiter=limit=0.89",
      "-f", "f32le", "-",
    ],
    { input, maxBuffer: 1 << 28 },
  );
  return new Float32Array(out.buffer, out.byteOffset, out.byteLength / 4).slice(0, mix.length);
}

function encode(mix, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const input = Buffer.from(mix.buffer, mix.byteOffset, mix.byteLength);
  execFileSync(
    FFMPEG,
    ["-v", "error", "-y", "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "-", "-c:a", "aac", "-b:a", "32k", "-movflags", "+faststart", file],
    { input, maxBuffer: 1 << 28 },
  );
}

/** Loudness every 50 ms, as one base-36 digit (0 silent to z loudest). */
function envelope(mix) {
  const step = samples(ENV_MS);
  let out = "";
  for (let i = 0; i < mix.length; i += step) {
    let sum = 0;
    const end = Math.min(mix.length, i + step);
    for (let j = i; j < end; j++) sum += mix[j] * mix[j];
    const db = 20 * Math.log10(Math.sqrt(sum / Math.max(1, end - i)) + 1e-9);
    const v = Math.max(0, Math.min(35, Math.round(((db + 52) / 42) * 35)));
    out += v.toString(36);
  }
  return out;
}

// ── Build ────────────────────────────────────────────────────────────────────
const messages = {
  en: JSON.parse(fs.readFileSync(path.join(ROOT, "src", "messages", "en.json"), "utf8")).callDemo,
  fr: JSON.parse(fs.readFileSync(path.join(ROOT, "src", "messages", "fr.json"), "utf8")).callDemo,
};
const timing = fs.existsSync(TIMING) ? JSON.parse(fs.readFileSync(TIMING, "utf8")) : { envMs: ENV_MS, audio: {} };
timing.envMs = ENV_MS;
const built = [];

for (const lang of ["en", "fr"]) {
  for (const id of SCENARIO_IDS) {
    for (const [variant, spec] of Object.entries(SCENARIOS[id].variants)) {
      const name = audioKey(lang, id, variant);
      if (only && only !== name) continue;
      const lines = messages[lang].scenarios[id].variants[variant].lines;
      const speakers = lineSpeakers(spec);
      if (lines.length !== speakers.length) {
        throw new Error(`${name}: ${lines.length} lines in messages, ${speakers.length} in scenarios.ts`);
      }

      const parts = [ring(RING_MS - 200), new Float32Array(samples(ANSWER_MS + 200))];
      let at = samples(RING_MS + ANSWER_MS);
      const steps = [];
      let prev = null;
      let li = 0;
      for (const [si, step] of spec.steps.entries()) {
        if ("pause" in step) {
          const quiet = step.hold ? line(step.pause, si + 7) : new Float32Array(samples(step.pause));
          steps.push([ms(at), ms(at + quiet.length)]);
          parts.push(quiet);
          at += quiet.length;
          continue;
        }
        const gap = step.gap ?? gapBefore(si, prev, step.line);
        const quiet = new Float32Array(samples(gap));
        parts.push(quiet);
        at += quiet.length;
        const clip = await lineAudio(lines[li], step.line, lang, id, Boolean(step.bilingual));
        steps.push([ms(at), ms(at + clip.length)]);
        parts.push(clip);
        at += clip.length;
        prev = step.line;
        li++;
      }
      parts.push(new Float32Array(samples(350)));
      const mix = phoneLine(concat(parts));
      const file = path.join(OUT_DIR, lang, `${id}-${variant}.m4a`);
      encode(mix, file);
      timing.audio[name] = { ms: ms(mix.length), steps, env: envelope(mix) };
      built.push({ name, file, lang, lines });
      console.log(`${name}: ${(mix.length / RATE).toFixed(1)} s, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
    }
  }
}

const sorted = Object.fromEntries(Object.entries(timing.audio).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(TIMING, JSON.stringify({ envMs: ENV_MS, audio: sorted }, null, 2) + "\n");
console.log(`timing: ${path.relative(ROOT, TIMING)}`);

// ── Verify: what a listener would hear, against the script ──────────────────
const words = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
if (verify) {
  for (const { name, file, lang, lines } of built) {
    const form = new FormData();
    form.append("file", new Blob([fs.readFileSync(file)], { type: "audio/mp4" }), path.basename(file));
    form.append("model", STT_MODEL);
    form.append("language", lang);
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    const heard = res.ok ? (await res.json()).text : `(transcription failed: ${res.status})`;
    const script = words(lines.map((l) => spoken(l, lang)).join(" "));
    const got = words(heard);
    const wer = distance(script, got) / script.length;
    console.log(`\n${name}: word error ${(wer * 100).toFixed(1)}%\n  heard: ${heard}`);
  }
}
