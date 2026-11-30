import {
  ENDED_MS,
  RING_MS,
  SUMMARY_MS,
  type Patch,
  type Speaker,
  type VariantSpec,
} from "./scenarios";

/** One recording's timing, as written by scripts/build-call-demo-audio.mjs. */
export type AudioTiming = {
  /** Length of the recording, ms. */
  ms: number;
  /** [start, end] of every step of the variant (lines and pauses), ms. */
  steps: [number, number][];
  /** Loudness every `envMs`, one base-36 digit each (0 silent, z loudest). */
  env: string;
};

export type Segment = {
  start: number;
  end: number;
  /** A spoken line, or a moment without speech (calendar check, hold). */
  kind: "line" | "pause";
  /** The line spoken, or for a pause the last line before it (-1: none). */
  line: number;
  who: Speaker | null;
  set: Patch;
};

export type Timeline = {
  segments: Segment[];
  /** [start, end] of every line, in order. */
  lines: [number, number][];
  speakers: Speaker[];
  /** When the receptionist picks up (end of the ring). */
  answerAt: number;
  /** When the first word is spoken. */
  talkAt: number;
  /** End of the recording: the audio is silent from here. */
  audioMs: number;
  /** The call is over (hang-up), then the summary arrives. */
  endedAt: number;
  summaryAt: number;
  /** One full run, summary rest included. */
  total: number;
  env: string;
  envMs: number;
  /** How many capabilities the variant shows in all. */
  capCount: number;
};

export type Stage = "ring" | "answer" | "talk" | "ended" | "summary";

export type CallState = {
  stage: Stage;
  /** Last segment started (-1 before the first word). */
  segment: number;
  /** Last line started (-1: none yet). */
  line: number;
  /** Who is speaking right now; null in a gap or a pause. */
  speaking: Speaker | null;
  fields: number;
  urgent: boolean;
  card: "details" | "action";
  action: number;
  connected: boolean;
  hold: boolean;
  caps: number;
  /** Coarse chapter, for the hero copy beside the phone. */
  phase: "call" | "card" | "notify";
};

export function buildTimeline(
  spec: VariantSpec,
  timing: AudioTiming,
  envMs: number,
): Timeline {
  if (timing.steps.length !== spec.steps.length) {
    throw new Error(
      `audio timing has ${timing.steps.length} steps, the scenario ${spec.steps.length}`,
    );
  }
  const segments: Segment[] = [];
  const lines: [number, number][] = [];
  const speakers: Speaker[] = [];
  spec.steps.forEach((step, index) => {
    const [start, end] = timing.steps[index]!;
    if ("line" in step) {
      lines.push([start, end]);
      speakers.push(step.line);
      segments.push({ start, end, kind: "line", line: lines.length - 1, who: step.line, set: step.set ?? {} });
    } else {
      segments.push({ start, end, kind: "pause", line: lines.length - 1, who: null, set: step.set ?? {} });
    }
  });
  const talkEnd = segments[segments.length - 1]!.end;
  const endedAt = talkEnd + 250;
  const summaryAt = endedAt + ENDED_MS;
  return {
    segments,
    lines,
    speakers,
    answerAt: RING_MS,
    talkAt: segments[0]!.start,
    audioMs: timing.ms,
    endedAt,
    summaryAt,
    total: summaryAt + SUMMARY_MS,
    env: timing.env,
    envMs,
    capCount: spec.caps.length,
  };
}

const START: Omit<CallState, "stage" | "segment" | "line" | "speaking" | "phase"> = {
  // The caller ID is known from the first ring.
  fields: 1,
  urgent: false,
  card: "details",
  action: 0,
  connected: false,
  hold: false,
  caps: 0,
};

/** Everything on screen at `t` ms into the call. Pure. */
export function stateAt(tl: Timeline, t: number): CallState {
  const state: CallState = { ...START, stage: "ring", segment: -1, line: -1, speaking: null, phase: "call" };
  if (t < tl.answerAt) return state;
  state.stage = t < tl.talkAt ? "answer" : t < tl.endedAt ? "talk" : t < tl.summaryAt ? "ended" : "summary";
  for (let i = 0; i < tl.segments.length; i++) {
    const seg = tl.segments[i]!;
    if (seg.start > t) break;
    Object.assign(state, seg.set);
    state.segment = i;
    state.line = seg.line;
    state.speaking = seg.kind === "line" && t < seg.end ? seg.who : null;
  }
  if (state.stage === "ended" || state.stage === "summary") {
    state.speaking = null;
    state.hold = false;
  }
  if (state.stage === "summary") state.caps = tl.capCount;
  state.phase =
    state.stage === "summary" ? "notify" : state.line >= 1 ? "card" : "call";
  return state;
}

/** A short key that changes only when what React renders changes. */
export function stateKey(s: CallState) {
  return `${s.stage}|${s.segment}|${s.speaking ?? "-"}`;
}

/** Loudness 0..1 at `t` ms, from the recording's envelope (interpolated). */
export function loudness(tl: Timeline, t: number) {
  const at = t / tl.envMs;
  const i = Math.floor(at);
  if (i < 0 || i >= tl.env.length) return 0;
  const a = parseInt(tl.env[i]!, 36) / 35;
  const b = i + 1 < tl.env.length ? parseInt(tl.env[i + 1]!, 36) / 35 : a;
  return a + (b - a) * (at - i);
}

/**
 * How many words of a line have been said `t` ms in, as a fraction (2.5 =
 * two words and half the third). Words take time in proportion to their
 * length, which follows real speech more closely than an even split.
 */
export function wordsSaid(text: string, span: [number, number], t: number) {
  const words = text.split(/\s+/);
  if (t >= span[1]) return words.length;
  if (t <= span[0]) return 0;
  const weights = words.map((w) => w.length + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  let target = ((t - span[0]) / (span[1] - span[0])) * total;
  for (let i = 0; i < weights.length; i++) {
    if (target < weights[i]!) return i + target / weights[i]!;
    target -= weights[i]!;
  }
  return words.length;
}

/** m:ss */
export function clock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
