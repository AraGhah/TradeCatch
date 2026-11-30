import timingFile from "./audio-timing.json";
import { scenarioCopy, type CallDemoData } from "./copy";
import { audioKey, variantFor, type ScenarioId } from "./scenarios";
import type { AudioTiming } from "./timeline";

const TIMING = timingFile as unknown as { envMs: number; audio: Record<string, AudioTiming> };

export type DemoFlags = { booking: boolean; transfer: boolean };

/**
 * One trade's call for the page's locale and the launch flags in force: the
 * words, the timing of its recording and where the recording is. Server only,
 * so the timing of every recording never ships to the browser: each demo gets
 * the one it plays.
 */
export function callDemoData(
  raw: (key: string) => unknown,
  locale: string,
  id: ScenarioId,
  flags: DemoFlags,
): CallDemoData {
  const lang = locale.startsWith("fr") ? "fr" : "en";
  const variant = variantFor(id, flags);
  const key = audioKey(lang, id, variant);
  const timing = TIMING.audio[key];
  if (!timing) throw new Error(`No audio timing for ${key}: run scripts/build-call-demo-audio.mjs`);
  return {
    scenario: scenarioCopy(raw, id, variant),
    timing,
    envMs: TIMING.envMs,
    audioSrc: `/demo-audio/${key}.m4a`,
  };
}
