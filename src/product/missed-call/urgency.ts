import type {
  ClientAccount,
  UrgencyClassification,
  UrgencyLevel,
  UrgencyRubricEntry,
} from "./types";

export const HARDCODED_CRITICAL_TRIGGERS: {
  id: string;
  patterns: RegExp[];
}[] = [
  {
    id: "critical_gas",
    patterns: [
      /\b(gazs?|gases?|odeur de gaz|smell of gas|fuite de gaz|gas leak)\b/i,
      // "I smell gas", "smells like gas", "gas smell", "leaking gas". A bare
      // "gas" must not trigger: "gas stove quote" is a routine request.
      /\b(smell(s|ed|ing)?( like| of)? gas|gas (smell|odou?r|leak(s|ing)?)|leaking gas|gas is (leaking|escaping|hissing)|rotten eggs?)\b/i,
      /\b(propane|monoxyde|carbon monoxide|co detector)\b/i,
    ],
  },
  {
    id: "critical_fire",
    patterns: [/\b(feu|fire|flammes?|fumee|smoke|brule|burning)\b/i],
  },
  {
    id: "critical_flood",
    patterns: [
      /\b(inondation|inondee?s?|flooding|flood|debordement|sewer backup|refoulement)\b/i,
    ],
  },
  {
    id: "critical_electrical",
    patterns: [
      /\b(electrique expose|exposed wire|fil nu|fils nus)\b/i,
      /\b(etincelles?|sparks?|arc electrique|arcing)\b/i,
      /\b(panneau electrique|electrical panel|breaker(s)? spark)/i,
      /\b(panne electrique totale|power outage everywhere|compteur brule)\b/i,
    ],
  },
  {
    id: "critical_structural",
    patterns: [/\b(effondrement|collapse|gaz toxique|toxic)\b/i],
  },
];

function normalize(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u2019']/g, "'")
    .replace(/[^a-z0-9\s']/g, " ")
    .replace(/\s+/g, " ");
}

function matchRubric(
  text: string,
  entry: UrgencyRubricEntry,
): string | undefined {
  const t = normalize(text);
  for (const kw of [...entry.keywordsFr, ...entry.keywordsEn]) {
    const k = normalize(kw);
    if (k.length >= 3 && t.includes(k)) return kw;
  }
  return undefined;
}

/*
 * What the caller SAYS about urgency, directly or not. Same rules as the voice
 * agent (agents/receptionist/urgency.py): "it can wait" is checked first
 * ("pas urgent" contains "urgent"), "not an emergency" alone means it can wait,
 * and a bare "rapidement" counts only about the visit or the work.
 */
const STATED_DENIAL =
  /\b(?:(?:not|isn'?t|is not|no) (?:an |a real )?emergency|(?:pas|rien de|aucune?) (?:une |d'|de )?(?:vraie )?urgence|pas d'urgence)\b/g;
const STATED_NOT_URGENT = new RegExp(
  [
    String.raw`(?:not|isn'?t|is not|nothing|no) (?:that |too |really |very |super )?urgent`,
    String.raw`no (?:rush|hurry)|not in a (?:rush|hurry)|whenever (?:you can|is convenient)`,
    String.raw`(?:it )?can wait`,
    String.raw`(?:pas|rien de|rien d'|aucunement) (?:tres |vraiment |si |trop |super )?(?:urgent|pressee?|presse)`,
    String.raw`pas (?:de presse|le feu)`,
    String.raw`(?:ca|cela) (?:peut|pourrait) attendre`,
    String.raw`quand vous (?:pouvez|aurez le temps)`,
  ]
    .map((p) => `\\b(?:${p})\\b`)
    .join("|"),
);
const STATED_URGENT = new RegExp(
  [
    String.raw`urgent|urgente|urgently|urgence|urgency`,
    String.raw`asap|as soon as (?:possible|you can)|right away|immediately|straight away`,
    String.raw`(?:need|needs|want) (?:someone|somebody|a (?:plumber|technician|tech|electrician)|it fixed|this fixed|help) (?:quickly|fast|soon|today|now|right now|this week|tonight|asap)`,
    String.raw`(?:today|tonight) if (?:possible|you can)|same day|can'?t wait|cannot wait|it'?s (?:pretty )?pressing`,
    String.raw`le plus (?:vite|tot|rapidement) possible|au plus vite|des que possible|aussitot que possible`,
    String.raw`(?:besoin|venir|passer|quelqu'un|intervenir|reparer|regler|faire|envoyer|technicien)(?: [a-z']+){0,6} (?:rapidement|vite)`,
    String.raw`au plus sacrant|(?:je suis|on est|c'est|ca) (?:un peu |assez |quand meme )?press(?:e|ee|ant)|ca presse`,
    String.raw`aujourd'hui meme|des aujourd'hui|(?:quelqu'un|technicien) (?:aujourd'hui|ce soir)`,
  ]
    .map((p) => `\\b(?:${p})\\b`)
    .join("|"),
);

/**
 * "priority" when the caller says they need someone soon (even "sort of
 * urgent", "j'aurais besoin de quelqu'un rapidement"), "routine" when they say
 * it can wait, null when they said nothing about it.
 */
export function statedUrgency(
  text: string,
): { level: "priority" | "routine"; phrase: string } | null {
  const n = normalize(text).replace(/-/g, " ");
  const denied = STATED_DENIAL.test(n);
  STATED_DENIAL.lastIndex = 0;
  const rest = n.replace(STATED_DENIAL, " ");
  const negative = STATED_NOT_URGENT.exec(rest);
  if (negative) return { level: "routine", phrase: negative[0] };
  const positive = STATED_URGENT.exec(rest);
  if (positive) return { level: "priority", phrase: positive[0] };
  if (denied) return { level: "routine", phrase: "not an emergency" };
  return null;
}

const NO_FIRE_IDIOM = /\bpas\s+(?:le|de)\s+feu\b/gi;

export type UrgencyLogEntry = {
  at: string;
  classification: UrgencyClassification;
  textSample: string;
};

export function classifyUrgency(input: {
  issueDescription: string;
  rubric: UrgencyRubricEntry[];
  at?: Date;
}): { classification: UrgencyClassification; log: UrgencyLogEntry } {
  const text = input.issueDescription.trim();
  const normalized = normalize(text);
  const at = (input.at ?? new Date()).toISOString();
  // "(Il n'y a / y'a) pas le feu" is the Québec "no rush", not a fire. Only the
  // idiom is taken out: smoke, flames or "en feu" in the same sentence still count.
  const scanNormalized = normalized.replace(NO_FIRE_IDIOM, " ");
  const scanText = text.replace(NO_FIRE_IDIOM, " ");

  for (const trigger of HARDCODED_CRITICAL_TRIGGERS) {
    for (const pattern of trigger.patterns) {
      if (pattern.test(scanNormalized) || pattern.test(scanText)) {
        const classification: UrgencyClassification = {
          level: "critical",
          source: trigger.id,
          requiresHuman: true,
          escalated: true,
          matchedKeyword: trigger.id,
        };
        return {
          classification,
          log: { at, classification, textSample: text.slice(0, 200) },
        };
      }
    }
  }

  let best: {
    level: UrgencyLevel;
    entry: UrgencyRubricEntry;
    kw: string;
  } | null = null;
  const rank: Record<UrgencyLevel, number> = {
    routine: 0,
    priority: 1,
    critical: 2,
  };

  for (const entry of input.rubric) {
    const kw = matchRubric(normalized, entry);
    if (!kw) continue;
    if (!best || rank[entry.level] > rank[best.level]) {
      best = { level: entry.level, entry, kw };
    }
  }

  // The caller's own words about urgency ("it's sort of urgent") raise a
  // routine match to priority; the owner's rubric still decides anything higher.
  const stated = statedUrgency(text);
  if (
    stated?.level === "priority" &&
    (!best || rank[best.level] < rank.priority)
  ) {
    const classification: UrgencyClassification = {
      level: "priority",
      source: "caller_stated",
      requiresHuman: false,
      escalated: false,
      matchedKeyword: stated.phrase,
    };
    return {
      classification,
      log: { at, classification, textSample: text.slice(0, 200) },
    };
  }

  if (best) {
    const requiresHuman = best.level === "critical";
    const classification: UrgencyClassification = {
      level: best.level,
      source: `rubric:${best.entry.id}`,
      requiresHuman,
      escalated: requiresHuman,
      matchedKeyword: best.kw,
    };
    return {
      classification,
      log: { at, classification, textSample: text.slice(0, 200) },
    };
  }

  if (text.length < 8) {
    const classification: UrgencyClassification = {
      level: "routine",
      source: "uncertain:short_description",
      requiresHuman: true,
      escalated: true,
    };
    return {
      classification,
      log: { at, classification, textSample: text },
    };
  }

  const classification: UrgencyClassification = {
    level: "routine",
    source: "default:routine",
    requiresHuman: false,
    escalated: false,
  };
  return {
    classification,
    log: { at, classification, textSample: text.slice(0, 200) },
  };
}

export function defaultUrgencyRubric(): UrgencyRubricEntry[] {
  return [
    {
      id: "priority_no_heat",
      level: "priority",
      keywordsFr: ["pas de chaleur", "chaudiere en panne", "congel", "gel"],
      keywordsEn: ["no heat", "furnace down", "frozen pipe"],
    },
    {
      id: "priority_water_leak",
      level: "priority",
      keywordsFr: ["fuite d'eau", "fuite importante", "eau partout"],
      keywordsEn: ["water leak", "major leak", "water everywhere"],
    },
    {
      id: "routine_maintenance",
      level: "routine",
      keywordsFr: ["entretien", "devis", "installation planifiee"],
      keywordsEn: ["maintenance", "quote", "scheduled install"],
    },
  ];
}

export function rosterTechnician(
  client: ClientAccount,
  id: string,
): { id: string; name: string; phone: string } | null {
  const fromRoster = client.technicianRoster.find(
    (t) => t.id === id && t.active,
  );
  if (fromRoster) {
    return {
      id: fromRoster.id,
      name: fromRoster.name,
      phone: fromRoster.phone,
    };
  }
  const legacy = client.onCallTechnicians.find((t) => t.id === id && t.active);
  if (legacy) return legacy;
  return null;
}
