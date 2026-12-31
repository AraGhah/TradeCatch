/**
 * How a customer turns call forwarding on and off at their own carrier.
 *
 * Every code below was read on the carrier's own support page (`source`) on
 * `CHECKED_ON`. A carrier that publishes only a menu path, or whose page could
 * not be read, gets no code: we never guess one, and we never assume that one
 * carrier's code works at another. TradeCatch cannot switch forwarding on or
 * off itself; the customer (or their carrier) always does.
 */

import type { AiCallMode } from "@/product/telephony/types";

export const CHECKED_ON = "2026-12-28";

/** Carriers change their codes: after this long, staff are asked to read the pages again. */
const RECHECK_AFTER_MS = 120 * 24 * 3_600_000;
export const codesNeedRecheck = (now: Date) =>
  now.getTime() - Date.parse(CHECKED_ON) > RECHECK_AFTER_MS;

export const CARRIERS = [
  "rogers",
  "bell",
  "telus",
  "fido",
  "koodo",
  "virgin_plus",
  "videotron",
  "fizz",
  "freedom",
  "voip",
  "other",
] as const;
export type CarrierId = (typeof CARRIERS)[number];

export const DEVICES = [
  "iphone",
  "android",
  "landline",
  "business_system",
  "voip",
  "other",
] as const;
export type DeviceId = (typeof DEVICES)[number];

export type ForwardingCase = "all" | "no_answer" | "busy" | "unreachable";

/** Message keys under app.phoneSetup.carrierNotes. */
export type CarrierNote =
  | "conditional_needs_no_voicemail"
  | "voicemail_restore_menu"
  | "pay_per_use"
  | "long_distance"
  | "canada_only"
  | "prepaid_unreachable_only"
  | "all_calls_ask_carrier";

type CarrierGuide = {
  name: string;
  /** codes: dial codes published; menu: a phone menu path; contact: ask the carrier. */
  kind: "codes" | "menu" | "contact";
  source?: string;
  /** Service code per case, e.g. "61" in *61*NUMBER#. */
  codes?: Partial<Record<ForwardingCase, string>>;
  /** What goes in front of the service code to cancel: "#61#" or "##61#". */
  cancelPrefix?: "#" | "##";
  /** The carrier publishes *#61# status codes. */
  statusCodes?: boolean;
  notes: CarrierNote[];
};

const ALL_CASES = { all: "21", no_answer: "61", busy: "67", unreachable: "62" } as const;
const CONDITIONAL = { no_answer: "61", busy: "67", unreachable: "62" } as const;

export const CARRIER_GUIDES: Record<CarrierId, CarrierGuide> = {
  rogers: {
    name: "Rogers",
    kind: "codes",
    source: "https://www.rogers.com/support/mobility/use-call-forwarding",
    codes: ALL_CASES,
    cancelPrefix: "##",
    statusCodes: true,
    notes: ["conditional_needs_no_voicemail"],
  },
  fido: {
    name: "Fido",
    kind: "codes",
    source: "https://www.fido.ca/support/mobility/call-forwarding",
    codes: ALL_CASES,
    cancelPrefix: "##",
    notes: ["conditional_needs_no_voicemail", "pay_per_use", "long_distance"],
  },
  bell: {
    name: "Bell",
    kind: "menu",
    source:
      "https://support.bell.ca/mobility/rate_plans_features/how_to_use_call_forwarding_on_my_mobile_phone",
    notes: ["voicemail_restore_menu", "pay_per_use", "long_distance"],
  },
  virgin_plus: {
    name: "Virgin Plus",
    kind: "menu",
    source: "https://www.virginplus.ca/en/support/faq.html?q=how-to-use-calling-features",
    notes: ["voicemail_restore_menu", "long_distance"],
  },
  telus: {
    name: "Telus",
    kind: "codes",
    source: "https://www.telus.com/en/business/support/article/call-forward-mobile",
    codes: CONDITIONAL,
    cancelPrefix: "#",
    notes: ["all_calls_ask_carrier"],
  },
  koodo: {
    name: "Koodo",
    kind: "codes",
    source: "https://www.koodomobile.com/en/help/call-forwarding",
    codes: CONDITIONAL,
    cancelPrefix: "#",
    notes: ["prepaid_unreachable_only", "all_calls_ask_carrier"],
  },
  freedom: {
    name: "Freedom Mobile",
    kind: "codes",
    source: "https://www.freedommobile.ca/en-CA/support/manage-call-forwarding-service",
    codes: ALL_CASES,
    cancelPrefix: "#",
    notes: ["canada_only"],
  },
  // Their support sites do not allow automated reading, so no code is shown.
  videotron: { name: "Vidéotron", kind: "contact", source: "https://www.videotron.com", notes: [] },
  fizz: { name: "Fizz", kind: "contact", source: "https://fizz.ca", notes: [] },
  voip: { name: "VoIP", kind: "contact", notes: [] },
  other: { name: "Other", kind: "contact", notes: [] },
};

/**
 * What to forward for each answering mode. A carrier's code is either on or off:
 * it cannot follow opening hours, so every mode but "answer every call" forwards
 * missed calls only and leaves the schedule to TradeCatch.
 */
export type ForwardingKind = "missed_calls_only" | "ai_answers_all";
export const forwardingKind = (mode: AiCallMode): ForwardingKind =>
  mode === "ai_answers_all" ? "ai_answers_all" : "missed_calls_only";

export type ForwardingStep = {
  case: ForwardingCase;
  /** Null: this carrier publishes no code for this case. */
  activate: string | null;
  cancel: string | null;
  status: string | null;
};

export type ForwardingInstructions = {
  kind: CarrierGuide["kind"];
  carrier: CarrierId;
  device: DeviceId;
  source: string | null;
  checkedOn: string;
  /** False until the TradeCatch line answers calls: forwarding now would lose them. */
  ready: boolean;
  steps: ForwardingStep[];
  notes: CarrierNote[];
};

/**
 * The steps for one customer. Mobile codes are shown only for a mobile phone:
 * a landline, office system or VoIP line uses other codes, so those customers
 * are sent to their provider. The mode decides which kinds of call to forward.
 */
export function forwardingInstructions(input: {
  carrier: CarrierId;
  device: DeviceId;
  mode: ForwardingKind;
  /** The number to forward to, or null while it does not answer calls yet. */
  tradecatchNumberE164: string | null;
}): ForwardingInstructions {
  const guide = CARRIER_GUIDES[input.carrier];
  const mobile = input.device === "iphone" || input.device === "android";
  const cases: ForwardingCase[] =
    input.mode === "ai_answers_all" ? ["all"] : ["no_answer", "busy", "unreachable"];
  const digits = (input.tradecatchNumberE164 ?? "")
    .replace(/\D/g, "")
    .replace(/^1(?=\d{10}$)/, "");
  const base = { carrier: input.carrier, device: input.device, checkedOn: CHECKED_ON, ready: digits.length > 0 };
  if (!mobile) {
    return { ...base, kind: "contact", source: null, steps: [], notes: [] };
  }
  const notes = guide.notes.filter((note) => {
    if (note === "all_calls_ask_carrier") return input.mode === "ai_answers_all";
    if (note === "conditional_needs_no_voicemail" || note === "prepaid_unreachable_only") {
      return input.mode === "missed_calls_only";
    }
    return true;
  });
  return {
    ...base,
    kind: guide.kind,
    source: guide.source ?? null,
    notes,
    steps: cases.map((c) => {
      const code = guide.codes?.[c];
      return {
        case: c,
        activate: code && digits ? `*${code}*${digits}#` : null,
        cancel: code && guide.cancelPrefix ? `${guide.cancelPrefix}${code}#` : null,
        status: code && guide.statusCodes ? `*#${code}#` : null,
      };
    }),
  };
}
