#!/usr/bin/env node
/**
 * Builds the homepage call demonstrations' audio from the scripts on screen.
 *
 *   node --env-file=<path to .env.local> scripts/build-call-demo-audio.mjs [--only en/heating-booked,fr/heating-booked] [--verify]
 *
 * For every locale, trade and recording (src/components/call-demo/scenarios.ts)
 * this:
 *   1. speaks each line of the `callDemo` messages with ElevenLabs
 *      (ELEVENLABS_API_KEY, model eleven_v3), with native voices: Québécois
 *      voices for French, North American voices for English. The opening line
 *      is split, as on a real call: the French welcome, then "How can I help
 *      you?" in English, both in the receptionist's own voice. Lines are cached
 *      in .artifacts/call-demo/tts by model, voice, settings and text;
 *   2. lays the lines out with natural pauses, after a short ring, with a quiet
 *      line during a transfer's hold (no music);
 *   3. band-limits the mix to a telephone line (300 to 3400 Hz), evens the
 *      levels and writes public/demo-audio/<locale>/<trade>-<recording>.m4a;
 *   4. writes src/components/call-demo/audio-timing.json: where every step
 *      starts and ends, and a loudness curve that drives the waveform, so the
 *      captions, the waveform and the dashboard can never drift from the audio.
 *
 * --verify (needs OPENAI_API_KEY) transcribes each file back (gpt-4o-transcribe) and prints how far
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
const TTS_MODEL = "eleven_v3";
const STT_MODEL = "gpt-4o-transcribe";

const { SCENARIOS, SCENARIO_IDS, RING_MS, ANSWER_MS, audioKey, lineSpeakers } = await import(
  pathToFileURL(path.join(ROOT, "src", "components", "call-demo", "scenarios.ts")).href
);

const args = process.argv.slice(2);
const only = args.includes("--only") ? new Set(args[args.indexOf("--only") + 1].split(",")) : null;
const verify = args.includes("--verify");
const key = process.env.ELEVENLABS_API_KEY;
const openaiKey = process.env.OPENAI_API_KEY;
if (!key) {
  console.error("ELEVENLABS_API_KEY is not set (run with --env-file=<path to .env.local>).");
  process.exit(1);
}
if (verify && !openaiKey) {
  console.error("--verify needs OPENAI_API_KEY.");
  process.exit(1);
}

const FFMPEG = (() => {
  if (spawnSync("ffmpeg", ["-version"]).status === 0) return "ffmpeg";
  const local = path.join(ROOT, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
  if (fs.existsSync(local)) return local;
  throw new Error("ffmpeg not found");
})();

// ── Voices (ElevenLabs voice ids, per language) ─────────────────────────────
// French lines use Québécois voices, English lines North American ones. Each
// person keeps one voice for the whole call, also across the bilingual welcome.
// eleven_v3 takes stability 0 (creative), 0.5 (natural) or 1 (robust).
const AGENT = {
  en: "hpp4J3VqNfWAUOO0d1Us", // Bella: professional, bright, warm
  fr: "WW0JfNPk5DgcQdM0d6X6", // Claudia: Québec French, conversational
};
const PEOPLE = {
  heating: {
    // Sam, a homeowner calling about a noisy furnace.
    caller: { en: "iP95p4xoKVk53GoZ742B", fr: "vB6a2kqKn8Uola8QAlvL" }, // Chris; Max (Québécois)
  },
  plumbing: {
    // Julie, right after a pipe burst; Éric, the on-call plumber.
    caller: { en: "EXAVITQu4vr4xnSDxMaL", fr: "UJCi4DDncuo0VJDSIegj" }, // Sarah; Amélie (Québec)
    owner: { en: "TX3LPaxmHKxFdv7VOQHJ", fr: "j9RedbMRSNQ74PyikQwD" }, // Liam; Louis Boutin (Québec)
  },
  electrical: {
    // David, following up on a quote; Marc, the owner.
    caller: { en: "y0s2ExEMuum3muUnA6Zd", fr: "j9RedbMRSNQ74PyikQwD" }, // Marcus; Louis Boutin (Québec)
    owner: { en: "iP95p4xoKVk53GoZ742B", fr: "2dxaXwaYxEEIDjoHj0V4" }, // Chris; Leo (Québec)
  },
};
const SETTINGS = { stability: 0.5, similarity_boost: 0.8, style: 0, use_speaker_boost: true, speed: 1 };

// ── How people really talk ───────────────────────────────────────────────────
// The captions stay clean, like subtitles; the voices say the line the way a
// person would on the phone: a filler here and there, a breath, a warmer or more
// relieved tone. Square brackets are eleven_v3 audio tags (delivery, never read
// aloud); "..." is a short hesitation. Keep it light: one touch per line at most,
// and the receptionist calmer than the caller.
const HUMAN = {
  en: {
    "Hi! My furnace makes a loud banging noise every time it starts.":
      "Hi, yeah... um, my furnace makes this loud banging noise every time it starts.",
    "I see. Is it still heating? And do you smell any gas?":
      "Okay, I see. Is it still heating? And... do you smell any gas?",
    "It still heats, and no smell. Could someone come by tomorrow morning?":
      "Uh, it still heats, yeah, and no smell. Could someone come by tomorrow morning?",
    "Sure. What’s your name and the service address?": "Sure. What’s your name, and the service address?",
    "Sam Tremblay, 24 Maple Street, in Laval.": "Sam Tremblay... 24 Maple Street, in Laval.",
    "Thanks, Sam. One moment, I’m checking the calendar.": "Thanks, Sam. One moment... I’m just checking the calendar.",
    "Tomorrow morning is full. I can offer tomorrow at 1 p.m., or Friday at 8 a.m.":
      "Okay, so tomorrow morning is full. I can offer tomorrow at 1 p.m., or Friday at 8 a.m.",
    "Tomorrow at 1 works for me.": "Oh, tomorrow at 1 works for me.",
    "Yep, that’s right.": "Yep, that’s right.",
    "Great, thanks a lot!": "[relieved] Great, thanks a lot!",
    "You’re welcome, Sam. Have a good day!": "[warmly] You’re welcome, Sam. Have a good day!",
  },
  fr: {
    "Bonjour! Ma fournaise fait un gros bruit de cognement chaque fois qu’elle part.":
      "Bonjour! Euh, ma fournaise fait un gros bruit de cognement chaque fois qu’elle part.",
    "Je vois. Est-ce qu’elle chauffe encore? Sentez-vous une odeur de gaz?":
      "Je vois. Est-ce qu’elle chauffe encore? Pis... sentez-vous une odeur de gaz?",
    "Elle chauffe encore, pis aucune odeur. Quelqu’un pourrait passer demain matin?":
      "Euh, elle chauffe encore, oui, pis aucune odeur. Quelqu’un pourrait passer demain matin?",
    "Sam Tremblay, 24, rue des Érables, à Laval.": "Sam Tremblay... 24, rue des Érables, à Laval.",
    "Merci, Sam. Un instant, je vérifie l’horaire.": "Merci, Sam. Un instant... je vérifie l’horaire.",
    "Demain matin est complet. Je peux vous offrir demain à 13 h, ou vendredi à 8 h.":
      "Bon, demain matin est complet. Je peux vous offrir demain à 13 h, ou vendredi à 8 h.",
    "Demain 13 h, c’est parfait.": "Ah, demain 13 h, c’est parfait.",
    "Super, merci beaucoup!": "[relieved] Super, merci beaucoup!",
    "Ça me fait plaisir, Sam. Bonne journée!": "[warmly] Ça me fait plaisir, Sam. Bonne journée!",
  },
};

/** What the voice reads, when it differs from the caption. */
function spoken(text, lang) {
  const human = HUMAN[lang][text] ?? text;
  // A civic number in words: read as digits, "118, avenue" came out as "1118".
  if (lang === "fr") return human.replace(/(\d+) h\b/g, "$1 heures").replace(/\b118,/g, "cent dix-huit,");
  return human;
}

/** The words a listener should hear: the spoken line without its audio tags. */
const heardText = (text, lang) => spoken(text, lang).replace(/\[[^\]]*\]\s*/g, "");

// ── Text to speech, cached ───────────────────────────────────────────────────
async function tts(text, voice, lang) {
  fs.mkdirSync(CACHE, { recursive: true });
  const id = createHash("sha256").update(JSON.stringify(["elevenlabs", TTS_MODEL, voice, lang, SETTINGS, text])).digest("hex").slice(0, 24);
  const file = path.join(CACHE, `${id}.mp3`);
  if (fs.existsSync(file)) return file;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: TTS_MODEL, language_code: lang, voice_settings: SETTINGS }),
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
  const voice = (who === "agent" ? AGENT : PEOPLE[scenario][who])[lang];
  if (bilingual) {
    // "Bonjour, ici Lucie de …." in French, then the question in English.
    const cut = text.indexOf(". ") + 1;
    const fr = level(decode(await tts(text.slice(0, cut).trim(), voice, "fr")));
    const en = level(decode(await tts(text.slice(cut).trim(), voice, "en")));
    return concat([fr, new Float32Array(samples(260)), en]);
  }
  return level(decode(await tts(spoken(text, lang), voice, lang)));
}

/** A real line is never digitally silent: a faint hiss under the whole call. */
function withLineNoise(mix) {
  const floor = line(ms(mix.length), 91);
  return mix.map((s, i) => s + floor[i] * 0.7);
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
      if (only && !only.has(name)) continue;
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
      const mix = phoneLine(withLineNoise(concat(parts)));
      const file = path.join(OUT_DIR, lang, `${id}-${variant}.m4a`);
      encode(mix, file);
      timing.audio[name] = { ms: ms(mix.length), steps, env: envelope(mix) };
      built.push({ name, file, lang, lines: lines.map((l) => heardText(l, lang)) });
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
      headers: { Authorization: `Bearer ${openaiKey}` },
      body: form,
    });
    const heard = res.ok ? (await res.json()).text : `(transcription failed: ${res.status})`;
    const script = words(lines.join(" "));
    const got = words(heard);
    const wer = distance(script, got) / script.length;
    console.log(`\n${name}: word error ${(wer * 100).toFixed(1)}%\n  heard: ${heard}`);
  }
}
