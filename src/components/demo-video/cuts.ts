/**
 * The spoken and captioned script for the missed-call demo video — the single source of
 * truth for narration audio, scene timing, burned-in captions and the VTT
 * tracks. Nothing here may imply more than the product does:
 *
 * - The receptionist takes an appointment *request*; the team confirms the
 *   slot (it never promises one on the call).
 * - Missed-call recovery is a controlled pilot; the closing card must keep
 *   saying so.
 * - The business, people and numbers are fictional and labelled illustrative.
 *
 * After editing any line, regenerate the media in this order:
 *   npx tsx scripts/demo-media.ts script | python scripts/generate-demo-narration.py
 *   npx tsx scripts/demo-media.ts captions
 *   (the recording scripts and published cuts were removed on 2026-11-27,
 *   see proof-assets/DEMO-SCRIPT.md)
 */

export type DemoLocale = "en" | "fr";
export type DemoCut = "missed-call";

export const DEMO_CUTS: DemoCut[] = ["missed-call"];
export const DEMO_LOCALES: DemoLocale[] = ["en", "fr"];

/** `none` is a caption-only line: shown and captioned, never spoken. */
export type Voice = "narrator" | "agent" | "caller" | "none";

export type Segment = {
  voice: Voice;
  text: string;
  /** Words tinted orange in the burned-in caption. */
  highlights?: string[];
  /** Caption-only lines need an explicit on-screen hold. */
  holdSec?: number;
};

export type SceneKey =
  | "contractor"
  | "closing"
  | "textBack"
  | "leadCaptured"
  | "quoteFollowUp";

export type SceneScript = {
  key: SceneKey;
  /** The scene never runs shorter than this, even if its audio is brief. */
  minSec: number;
  segments: Record<DemoLocale, Segment[]>;
};

export const TTS_VOICES: Record<DemoLocale, Record<Exclude<Voice, "none">, string>> = {
  en: {
    narrator: "en-US-AndrewNeural",
    agent: "en-US-AvaNeural",
    caller: "en-US-ChristopherNeural",
  },
  fr: {
    narrator: "fr-CA-AntoineNeural",
    agent: "fr-CA-SylvieNeural",
    caller: "fr-CA-JeanNeural",
  },
};

/**
 * French stays near the voices' natural pace. The earlier +22–26% (to match the
 * English running time) compressed the vowels and ran the words together.
 */
export const TTS_RATES: Record<DemoLocale, Record<Exclude<Voice, "none">, string>> = {
  en: { narrator: "+14%", agent: "+12%", caller: "+12%" },
  fr: { narrator: "+4%", agent: "+2%", caller: "+2%" },
};

/**
 * What the voice should read when it differs from what is printed. Captions
 * keep the original text. The French voices would otherwise read the English
 * brand names with French letter rules and skip "10 h" as a bare "h".
 */
const SPOKEN_RESPELLING: Record<DemoLocale, [RegExp, string][]> = {
  en: [],
  fr: [
    [/\bTradeCatch\b/g, "Trède Catch"],
    [/\bNorthStar\b/g, "Nord Star"],
    [/\b10 h\b/g, "dix heures"],
  ],
};

export function spokenText(locale: DemoLocale, text: string): string {
  return SPOKEN_RESPELLING[locale].reduce(
    (out, [pattern, spoken]) => out.replace(pattern, spoken),
    text,
  );
}

/** Speaker labels used in the VTT track for dialogue lines. */
export const SPEAKER_LABELS: Record<DemoLocale, Record<Voice, string>> = {
  en: {
    narrator: "",
    agent: "Receptionist",
    caller: "Caller",
    none: "",
  },
  fr: {
    narrator: "",
    agent: "Réceptionniste",
    caller: "Client",
    none: "",
  },
};

const MISSED_CALL: SceneScript[] = [
  {
    key: "contractor",
    minSec: 7,
    segments: {
      en: [
        {
          voice: "narrator",
          text: "You're working. A customer calls. You miss it. And that customer might already be calling your competitor.",
          highlights: ["your competitor"],
        },
      ],
      fr: [
        {
          voice: "narrator",
          text: "Vous travaillez. Un client appelle. Vous manquez l'appel. Et ce client est peut-être déjà en train d'appeler votre concurrent.",
          highlights: ["votre concurrent"],
        },
      ],
    },
  },
  {
    key: "textBack",
    minSec: 11,
    segments: {
      en: [
        {
          voice: "narrator",
          text: "With TradeCatch, an eligible missed call triggers a text back under your company's name, so you reconnect before the opportunity disappears.",
          highlights: ["text back"],
        },
      ],
      fr: [
        {
          voice: "narrator",
          text: "Avec TradeCatch, un appel manqué admissible déclenche un texto au nom de votre entreprise, pour reprendre contact avant que l'occasion disparaisse.",
          highlights: ["texto"],
        },
      ],
    },
  },
  {
    key: "leadCaptured",
    minSec: 9,
    segments: {
      en: [
        {
          voice: "narrator",
          text: "TradeCatch captures the conversation, organizes the lead, and keeps you informed, all in one workspace.",
          highlights: ["one workspace"],
        },
      ],
      fr: [
        {
          voice: "narrator",
          text: "TradeCatch enregistre la conversation, organise la demande et vous tient informé, dans un seul espace de travail.",
          highlights: ["un seul espace de travail"],
        },
      ],
    },
  },
  {
    key: "quoteFollowUp",
    minSec: 9,
    segments: {
      en: [
        {
          voice: "narrator",
          text: "Sent a quote and heard nothing back? TradeCatch follows up automatically, and a reply stops the sequence.",
          highlights: ["reply stops the sequence"],
        },
      ],
      fr: [
        {
          voice: "narrator",
          text: "Une soumission envoyée, mais aucune nouvelle? TradeCatch relance automatiquement, et une réponse arrête la séquence.",
          highlights: ["réponse arrête la séquence"],
        },
      ],
    },
  },
  {
    key: "closing",
    minSec: 7,
    segments: {
      en: [
        {
          voice: "narrator",
          text: "Less chasing. More opportunities. TradeCatch: every call counts.",
          highlights: ["every call counts"],
        },
        {
          voice: "none",
          text: "Illustrative demo with a fictional business. Missed-call recovery runs as a controlled pilot.",
          highlights: ["Illustrative", "controlled pilot"],
          holdSec: 3,
        },
      ],
      fr: [
        {
          voice: "narrator",
          text: "Moins de temps à courir après les clients. Plus d'occasions. TradeCatch : chaque appel compte.",
          highlights: ["chaque appel compte"],
        },
        {
          voice: "none",
          text: "Démonstration illustrative avec une entreprise fictive. La récupération des appels manqués fonctionne en pilote contrôlé.",
          highlights: ["illustrative", "pilote contrôlé"],
          holdSec: 3,
        },
      ],
    },
  },
];

export const CUT_SCRIPTS: Record<DemoCut, SceneScript[]> = {
  "missed-call": MISSED_CALL,
};

/** Where a cut's media lives under /public. */
export const CUT_MEDIA: Record<
  DemoCut,
  { video: Record<DemoLocale, string>; captions: Record<DemoLocale, string> }
> = {
  "missed-call": {
    video: {
      en: "/demo-video/TradeCatch-MissedCall-EN.mp4",
      fr: "/demo-video/TradeCatch-MissedCall-FR.mp4",
    },
    captions: {
      en: "/demo-video/captions/missed-call-en.vtt",
      fr: "/demo-video/captions/missed-call-fr.vtt",
    },
  },
};

/** Phrases the published captions must keep, so a re-cut cannot drop them. */
export const HONESTY_MARKERS: Record<DemoCut, Record<DemoLocale, string[]>> = {
  "missed-call": {
    en: ["Illustrative demo", "fictional business", "controlled pilot"],
    fr: ["Démonstration illustrative", "entreprise fictive", "pilote contrôlé"],
  },
};

/** Gaps used when laying segments out back to back (seconds). */
export const LAYOUT = {
  leadIn: 0.4,
  dialogueGap: 0.3,
  narratorGap: 0.6,
  tail: 0.9,
} as const;
