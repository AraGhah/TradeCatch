/**
 * The demonstration calls: one per trade, each showing one thing the
 * receptionist does on the phone. Heating books an appointment, plumbing
 * handles an emergency, electrical hands the caller to a person.
 *
 * Every trade has two recordings. The "on" one shows a Professional feature
 * (booking, live transfer) and is used only once the operator has verified it
 * with its launch flag. Until then the "off" one plays: the same call ending
 * the way the product really handles it today (a request the team confirms,
 * an urgent callback, a callback for the owner).
 *
 * This file is the structure only. The words are in the `callDemo` messages
 * (EN and FR, one line per `line` entry, in order), so the captions on screen
 * and the recorded audio come from the same text. The audio build script
 * (scripts/build-call-demo-audio.mjs) reads this file too, so keep it free of
 * imports and of TypeScript that does not simply erase (Node strips the types).
 */

export type Speaker = "agent" | "caller" | "owner";

/** What changes on screen when a step starts. Unset keys keep their value. */
export type Patch = {
  /** How many of the request fields are known (caller ID, need, urgency, name, address). */
  fields?: number;
  /** The call has been recognised as urgent. */
  urgent?: boolean;
  /** Which card sits under the transcript. */
  card?: "details" | "action";
  /** Progress of the action card (calendar, request, transfer or callback). */
  action?: number;
  /** The caller is now talking with the owner (after a live transfer). */
  connected?: boolean;
  /** The caller waits on hold while the owner is rung and briefed. */
  hold?: boolean;
  /** Capabilities shown so far (see `caps`). */
  caps?: number;
};

export type Step =
  /** One spoken line. `gap` overrides the silence before it, in ms. */
  | { line: Speaker; set?: Patch; gap?: number; bilingual?: boolean }
  /** A moment without speech: the calendar check, or the hold while transferring. */
  | { pause: number; hold?: boolean; set?: Patch };

export type ActionKind = "slots" | "checks" | "transfer";

export type Capability =
  | "answer"
  | "bilingual"
  | "qualify"
  | "details"
  | "urgent"
  | "calendar"
  | "alternative"
  | "book"
  | "request"
  | "transfer"
  | "callback"
  | "summary";

/** Capabilities that are sold only with the Professional plan. */
export const PROFESSIONAL_CAPS: readonly Capability[] = [
  "calendar",
  "alternative",
  "book",
  "transfer",
];

export type VariantSpec = {
  steps: Step[];
  action: ActionKind;
  /** Capabilities in the order they light up (Patch.caps counts them). */
  caps: Capability[];
  /** For "slots": which slot is full and which one the caller takes. */
  busySlot?: number;
  pickedSlot?: number;
};

export type ScenarioSpec = {
  /** Which launch flag unlocks the "on" recording. */
  flag: "booking" | "transfer";
  on: string;
  off: string;
  variants: Record<string, VariantSpec>;
};

/** The three trades, in the order of the trade picker. */
export const SCENARIO_IDS = ["plumbing", "electrical", "heating"] as const;
export type ScenarioId = (typeof SCENARIO_IDS)[number];

/**
 * The calls a visitor can pick on the hero phone, in order. The first one is
 * the default (what the server renders). Adding a call here is all it takes to
 * offer it: the chooser, its label and the player read this list.
 */
export type HeroScenario = {
  id: ScenarioId;
  /** Key of its label in `callDemo.ui.scenarios`. */
  label: "service" | "transfer";
  /**
   * Offered only once this launch flag is on, so the site never demonstrates
   * a feature the product does not run. Its recording then shows the feature.
   */
  requires?: "booking" | "transfer";
  /** Sold only with Professional: the chooser says so. */
  professional?: boolean;
};

export const HERO_SCENARIOS: readonly HeroScenario[] = [
  { id: "heating", label: "service" },
  { id: "electrical", label: "transfer", requires: "transfer", professional: true },
];

/** The hero calls to offer for the launch flags in force (never empty). */
export function heroScenarios(flags: {
  booking: boolean;
  transfer: boolean;
}): HeroScenario[] {
  return HERO_SCENARIOS.filter((s) => !s.requires || flags[s.requires]);
}

/** The call the hero phone plays first: the service call (booked once scheduling is verified). */
export const HERO_SCENARIO: ScenarioId = HERO_SCENARIOS[0]!.id;

/** Ring before the receptionist answers, and the pick-up, in the audio. */
export const RING_MS = 1600;
export const ANSWER_MS = 650;
/** After the last word: the call ends, then the summary rests on screen. */
export const ENDED_MS = 1300;
export const SUMMARY_MS = 6500;

const greet = (caps: number): Step => ({
  line: "agent",
  bilingual: true,
  set: { caps },
});

export const SCENARIOS: Record<ScenarioId, ScenarioSpec> = {
  heating: {
    flag: "booking",
    on: "booked",
    off: "request",
    variants: {
      booked: {
        action: "slots",
        busySlot: 0,
        pickedSlot: 1,
        caps: ["answer", "bilingual", "qualify", "details", "calendar", "alternative", "book", "summary"],
        steps: [
          greet(2),
          { line: "caller", set: { fields: 2 } },
          { line: "agent", set: { caps: 3 } },
          { line: "caller", set: { fields: 3 } },
          { line: "agent" },
          { line: "caller", set: { fields: 5, caps: 4 } },
          { line: "agent", set: { card: "action", action: 0, caps: 5 } },
          { pause: 1200 },
          { line: "agent", gap: 0, set: { action: 1, caps: 6 } },
          { line: "caller", set: { action: 2 } },
          // The day, time and address read back, and a yes, before anything is booked.
          { line: "agent" },
          { line: "caller" },
          { line: "agent", set: { action: 3, caps: 7 } },
          { line: "caller" },
          { line: "agent" },
        ],
      },
      request: {
        action: "checks",
        caps: ["answer", "bilingual", "qualify", "details", "request", "summary"],
        steps: [
          greet(2),
          { line: "caller", set: { fields: 2 } },
          { line: "agent", set: { caps: 3 } },
          { line: "caller", set: { fields: 3 } },
          { line: "agent" },
          { line: "caller", set: { fields: 5, caps: 4 } },
          { line: "agent", set: { card: "action", action: 1, caps: 5 } },
          { line: "caller", set: { action: 2 } },
          { line: "agent" },
        ],
      },
    },
  },
  plumbing: {
    flag: "transfer",
    on: "oncall",
    off: "urgent",
    variants: {
      oncall: {
        action: "transfer",
        caps: ["answer", "bilingual", "urgent", "details", "transfer", "summary"],
        steps: [
          greet(2),
          { line: "caller", set: { fields: 2 } },
          { line: "agent", set: { urgent: true, fields: 3, caps: 3 } },
          { line: "caller" },
          { line: "agent" },
          { line: "caller", set: { fields: 5, caps: 4 } },
          { line: "agent", set: { card: "action", action: 0, caps: 5 } },
          { pause: 1700, hold: true, set: { action: 1, hold: true } },
          { pause: 1500, hold: true, set: { action: 2 } },
          { line: "owner", gap: 0, set: { action: 3, hold: false, connected: true } },
          { line: "caller" },
        ],
      },
      urgent: {
        action: "checks",
        caps: ["answer", "bilingual", "urgent", "details", "callback", "summary"],
        steps: [
          greet(2),
          { line: "caller", set: { fields: 2 } },
          { line: "agent", set: { urgent: true, fields: 3, caps: 3 } },
          { line: "caller" },
          { line: "agent" },
          { line: "caller", set: { fields: 5, caps: 4 } },
          { line: "agent", set: { card: "action", action: 1, caps: 5 } },
          { line: "caller", set: { action: 2 } },
          { line: "agent" },
        ],
      },
    },
  },
  electrical: {
    flag: "transfer",
    on: "transfer",
    off: "callback",
    variants: {
      transfer: {
        action: "transfer",
        caps: ["answer", "bilingual", "details", "qualify", "transfer", "summary"],
        steps: [
          greet(2),
          { line: "caller", set: { fields: 3 } },
          { line: "agent" },
          { line: "caller", set: { fields: 5, caps: 3 } },
          { line: "agent", set: { caps: 4 } },
          { line: "caller" },
          { line: "agent", set: { card: "action", action: 0, caps: 5 } },
          { pause: 1700, hold: true, set: { action: 1, hold: true } },
          { pause: 1500, hold: true, set: { action: 2 } },
          { line: "owner", gap: 0, set: { action: 3, hold: false, connected: true } },
          { line: "caller" },
        ],
      },
      callback: {
        action: "checks",
        caps: ["answer", "bilingual", "details", "qualify", "callback", "summary"],
        steps: [
          greet(2),
          { line: "caller", set: { fields: 3 } },
          { line: "agent" },
          { line: "caller", set: { fields: 5, caps: 3 } },
          { line: "agent", set: { caps: 4 } },
          { line: "caller" },
          { line: "agent", set: { card: "action", action: 1, caps: 5 } },
          { line: "caller" },
          { line: "agent", set: { action: 2 } },
        ],
      },
    },
  },
};

/** The recording a scenario plays for the launch flags in force. */
export function variantFor(
  id: ScenarioId,
  flags: { booking: boolean; transfer: boolean },
): string {
  const spec = SCENARIOS[id];
  return flags[spec.flag] ? spec.on : spec.off;
}

/** The spoken lines of a variant, in order (pauses excluded). */
export function lineSpeakers(spec: VariantSpec): Speaker[] {
  const out: Speaker[] = [];
  for (const step of spec.steps) if ("line" in step) out.push(step.line);
  return out;
}

/** The audio file and timing key for one recording. */
export function audioKey(locale: "en" | "fr", id: ScenarioId, variant: string) {
  return `${locale}/${id}-${variant}`;
}
