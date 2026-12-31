/**
 * Per-organization receptionist profile edited from the client workspace.
 *
 * Split of control (deliberate):
 * - Owner (via /app/receptionist): content — greetings, hours, routing targets,
 *   FAQ, emergency / fallback lines, notification email + SMS.
 * - Founder / ops only: which Twilio number the profile answers and whether it
 *   is activated (it is a paid plan and a Twilio cost).
 *
 * Toll-fraud guard: transfer / notification numbers must be Canadian NANP
 * numbers. Anything else (premium, international, Caribbean) is rejected, since
 * an editable dial target is otherwise a way to make the line call expensive
 * numbers. Founders can still configure any number via RECEPTIONIST_CONFIG_JSON.
 */

import { z } from "zod";
import { businessHoursSchema } from "@/product/business-hours/model";
import { isValidTimeZone } from "@/lib/time-zone";
import type { ClientAccount } from "@/product/missed-call/types";
import {
  DEFAULT_VOICES,
  MAX_BUSINESS_FACTS_CHARS,
  isReservedDemoPhone,
  parseReceptionistConfig,
  validateReceptionistConfig,
} from "./config";
import {
  defaultPhoneSettings,
  phoneSettingsSchema,
} from "@/product/telephony/phone-settings";
import {
  buildPromptValues,
  DEFAULT_SYSTEM_PROMPT,
  MAX_SYSTEM_PROMPT_CHARS,
  renderPromptTemplate,
} from "./system-prompt";
import { applyVoicePlanLimits, type VoiceCapabilities } from "./plan-limits";
import { ownerPhone, primaryPhone } from "./roster-phones";
import { callRoutingForProfile } from "@/product/telephony/ai-call-handling";
import type {
  CallHandlingMode,
  ReceptionistConfig,
  ReceptionistLanguage,
} from "./types";

const CANADIAN_AREA_CODES = new Set(
  (
    "204 226 236 249 250 263 289 306 343 354 365 367 368 382 403 416 418 428 431 437 438 450 468 474 " +
    "506 514 519 548 579 581 584 587 604 613 639 647 672 683 705 709 742 753 778 780 782 807 819 825 " +
    "867 873 879 902 905"
  ).split(" "),
);

/** Canadian geographic number, not an N11 service code. */
export function isSafeTransferNumber(e164: string): boolean {
  const m = /^\+1(\d{3})([2-9]\d{2})\d{4}$/.exec(e164.trim());
  if (!m) return false;
  const [, area, exchange] = m;
  if (!CANADIAN_AREA_CODES.has(area!)) return false;
  return !exchange!.endsWith("11");
}

const safePhone = z
  .string()
  .trim()
  .refine(
    isSafeTransferNumber,
    "must be a Canadian phone number in E.164 format (e.g. +14385551234)",
  );

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? undefined : v))
    .optional();

const optionalPhone = z
  .union([z.literal(""), safePhone])
  .transform((v) => (v === "" ? undefined : v))
  .optional();

const keyword = z.string().trim().min(2).max(40);

const stringList = (maxItems: number, maxLen: number) =>
  z.array(z.string().trim().min(1).max(maxLen)).max(maxItems).default([]);

export const knowledgeSchema = z.object({
  companyName: optionalText(120),
  industry: optionalText(60),
  services: stringList(40, 80),
  serviceAreas: stringList(40, 80),
  emergencyServices: z.boolean().default(false),
  emergencyHours: optionalText(120),
  /** Only prices the contractor explicitly provided — never invent. */
  startingPrices: optionalText(500),
  businessAddress: optionalText(200),
  /** The business's own public phone number, as callers should hear it. */
  businessPhone: optionalText(40),
  /** Free text, e.g. "Mon–Fri, next-day visits". Blank = derived from booking settings. */
  appointmentAvailability: optionalText(300),
  additionalInstructions: optionalText(2000),
});

/** Backup numbers after the secondary one; the voice agent rings at most three. */
export const MAX_ADDITIONAL_TRANSFER_NUMBERS = 2;

export const transferSettingsSchema = z.object({
  /**
   * warm: the person hears a short summary and accepts before the caller is put
   * through. cold: the person's phone rings straight into the call.
   */
  mode: z.enum(["warm", "cold"]).default("warm"),
  primaryTransferE164: optionalPhone,
  secondaryTransferE164: optionalPhone,
  additionalTransferE164s: z
    .array(safePhone)
    .max(MAX_ADDITIONAL_TRANSFER_NUMBERS)
    .default([]),
  conditions: z
    .array(
      z.enum([
        "caller_request",
        "urgent",
        "unknown_answer",
        "manager_request",
        "custom",
      ]),
    )
    .max(8)
    .default(["caller_request", "urgent", "unknown_answer"]),
  transferHours: z.enum(["always", "business_hours"]).default("always"),
  timeoutSeconds: z.number().int().min(10).max(120).default(30),
  /** Warm only: how long the person has to accept once they pick up. */
  confirmSeconds: z.number().int().min(15).max(120).default(45),
  failedAction: z
    .enum(["take_message", "urgent_lead", "voicemail"])
    .default("take_message"),
});

export const appointmentSettingsSchema = z.object({
  calendarProvider: z
    .enum(["none", "simulated", "google", "outlook"])
    .default("simulated"),
  durationMinutes: z.number().int().min(15).max(240).default(60),
  bufferMinutes: z.number().int().min(0).max(120).default(15),
  maxDailyBookings: z.number().int().min(1).max(50).optional(),
  bookingNoticeHours: z.number().int().min(0).max(168).default(2),
  confirmationMethod: z.enum(["sms", "email", "both", "none"]).default("sms"),
  bookableServices: stringList(20, 80),
  /**
   * Owner opt-in: the receptionist reads out open times from the schedule and
   * reserves the one the caller picks. Off = it only takes a requested time.
   */
  phoneBooking: z.boolean().default(false),
});

export const collectFieldsSchema = z.object({
  name: z.boolean().default(true),
  phone: z.boolean().default(true),
  service: z.boolean().default(true),
  location: z.boolean().default(true),
  description: z.boolean().default(true),
  urgency: z.boolean().default(true),
  preferredDate: z.boolean().default(true),
  notes: z.boolean().default(true),
});

export const profileSettingsSchema = z.object({
  receptionistName: optionalText(60),
  languages: z
    .array(z.enum(["fr", "en"]))
    .min(1)
    .max(2)
    .default(["fr", "en"]),
  defaultLanguage: z.enum(["fr", "en"]).default("fr"),
  voiceFr: optionalText(80),
  voiceEn: optionalText(80),
  communicationStyle: z
    .enum(["professional_friendly", "professional", "warm", "brief"])
    .default("professional_friendly"),
  speakingSpeed: z.enum(["slow", "normal", "fast"]).default("normal"),
  callHandlingMode: z
    .enum(["always", "business_hours", "after_hours", "overflow", "disabled"])
    .default("always"),
  greetingFr: optionalText(400),
  greetingEn: optionalText(400),
  afterHoursMessageFr: optionalText(400),
  afterHoursMessageEn: optionalText(400),
  businessHours: businessHoursSchema.optional(),
  /** Time zone the hours are read in. Unset = the phone client's. */
  timezone: z.string().trim().refine(isValidTimeZone, "invalid_timezone").optional(),
  personality: optionalText(600),
  businessFacts: optionalText(2000),
  /**
   * This business's own rewrite of the AI instructions (see system-prompt.ts).
   * Blank = the TradeCatch default, which keeps improving without a re-save.
   */
  systemPrompt: z
    .string()
    .trim()
    .max(MAX_SYSTEM_PROMPT_CHARS)
    .transform((v) => (v === "" ? undefined : v))
    .optional(),
  // Zod object `.default({})` returns the raw object without nested defaults —
  // always seed concrete defaults (or preprocess through the child schema).
  knowledge: knowledgeSchema.default({
    services: [],
    serviceAreas: [],
    emergencyServices: false,
  }),
  routing: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        phoneE164: safePhone,
        keywords: z.array(keyword).max(8).default([]),
      }),
    )
    .max(8)
    .default([]),
  faqs: z
    .array(
      z.object({
        question: optionalText(200),
        keywords: z.array(keyword).max(8).default([]),
        answerFr: z.string().trim().min(1).max(500),
        answerEn: z.string().trim().min(1).max(500),
      }),
    )
    .max(20)
    .default([])
    .superRefine((faqs, ctx) => {
      faqs.forEach((f, i) => {
        const keys =
          f.keywords.length > 0
            ? f.keywords
            : f.question
              ? f.question
                  .toLowerCase()
                  .split(/\s+/)
                  .map((w) => w.replace(/[^a-zàâäéèêëïîôùûüç0-9-]/gi, ""))
                  .filter((w) => w.length >= 2)
                  .slice(0, 8)
              : [];
        if (keys.length < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "provide keywords or a question",
            path: [i, "keywords"],
          });
        }
      });
    }),
  emergencyTransferE164: optionalPhone,
  fallbackTransferE164: optionalPhone,
  transferSettings: transferSettingsSchema.default({
    mode: "warm",
    additionalTransferE164s: [],
    conditions: ["caller_request", "urgent", "unknown_answer"],
    transferHours: "always",
    timeoutSeconds: 30,
    confirmSeconds: 45,
    failedAction: "take_message",
  }),
  appointmentSettings: appointmentSettingsSchema.default({
    calendarProvider: "simulated",
    durationMinutes: 60,
    bufferMinutes: 15,
    bookingNoticeHours: 2,
    confirmationMethod: "sms",
    bookableServices: [],
    phoneBooking: false,
  }),
  collectFields: collectFieldsSchema.default({
    name: true,
    phone: true,
    service: true,
    location: true,
    description: true,
    urgency: true,
    preferredDate: true,
    notes: true,
  }),
  phoneSettings: phoneSettingsSchema.default({
    connectionStatus: "disconnected",
    aiEnabled: true,
    inboundStrategy: "ai_first",
    voiceEngine: "gather",
    humanRingTimeoutSeconds: 25,
    callRecordingEnabled: false,
    forwardingInstructionsAck: false,
    ringHumanOnOverflow: true,
  }),
  notifyEmail: z
    .union([z.literal(""), z.string().trim().email().max(200)])
    .transform((v) => (v === "" ? undefined : v))
    .optional(),
  notifySmsE164: optionalPhone,
  /**
   * Owner switches for the after-call summary. Turning a channel off mutes it;
   * the destination stays saved, and the profile stays valid, so the line keeps
   * answering and every call is still recorded in Call History.
   */
  notifySmsEnabled: z.boolean().default(true),
  notifyEmailEnabled: z.boolean().default(true),
  /** Only emergencies produce a summary; routine calls stay in Call History. */
  notifyEmergencyOnly: z.boolean().default(false),
  collectPreferredTime: z.boolean().default(true),
});

export type ProfileSettings = z.infer<typeof profileSettingsSchema>;
export type KnowledgeSettings = z.infer<typeof knowledgeSchema>;
export type TransferSettings = z.infer<typeof transferSettingsSchema>;
export type AppointmentSettings = z.infer<typeof appointmentSettingsSchema>;

export function defaultProfileSettings(): ProfileSettings {
  return profileSettingsSchema.parse({});
}

function stylePersonality(
  style: ProfileSettings["communicationStyle"],
  existing?: string,
): string | undefined {
  const intro =
    "Introduce yourself as the business's receptionist and do not volunteer that you are automated. Never claim to be a person: if asked, say honestly and briefly that you are the virtual assistant.";
  const base: Record<ProfileSettings["communicationStyle"], string> = {
    professional_friendly: `Professional and friendly. ${intro} Keep answers short and conversational.`,
    professional: `Professional and concise. ${intro} Do not invent prices or services.`,
    warm: `Warm and reassuring. ${intro} Stay brief.`,
    brief: `Brief and direct. ${intro} Ask one question at a time.`,
  };
  const baked = base[style];
  if (!existing?.trim()) return baked;
  return `${baked} ${existing.trim()}`.slice(0, 2000);
}

/** Compose structured knowledge into the free-form facts string the brains use. */
export function composeBusinessFacts(
  knowledge: KnowledgeSettings | undefined,
  freeform?: string,
  opts?: { canTransfer?: boolean; maxChars?: number },
): string | undefined {
  const k = knowledge ?? {
    services: [],
    serviceAreas: [],
    emergencyServices: false,
  };
  const services = k.services ?? [];
  const areas = k.serviceAreas ?? [];
  const lines: string[] = [];
  if (k.companyName) lines.push(`Company: ${k.companyName}`);
  if (k.industry) lines.push(`Industry: ${k.industry}`);
  if (services.length) lines.push(`Services: ${services.join(", ")}`);
  if (areas.length) lines.push(`Service areas: ${areas.join(", ")}`);
  if (k.emergencyServices) {
    lines.push(
      `Emergency services: available${
        k.emergencyHours ? ` (${k.emergencyHours})` : ""
      }`,
    );
  } else {
    lines.push("Emergency services: not configured as available.");
  }
  if (k.startingPrices?.trim()) {
    lines.push(`Starting prices (approved only): ${k.startingPrices}`);
  } else {
    lines.push(
      "Pricing: do not quote any price; say a team member will confirm.",
    );
  }
  if (k.businessAddress) lines.push(`Address: ${k.businessAddress}`);
  if (k.additionalInstructions)
    lines.push(`Business rules: ${k.additionalInstructions}`);
  if (freeform?.trim()) lines.push(freeform.trim());
  const rule =
    opts?.canTransfer === false
      ? "Never invent services, prices, or arrival times. Never offer a live transfer; take a message for a callback instead."
      : "Never invent services, prices, or arrival times. Offer a human transfer when unsure.";
  let facts = lines.join("\n");
  const room = (opts?.maxChars ?? Infinity) - rule.length - 1;
  // Cut the owner's own text, at a word, never the closing rule.
  if (facts.length > room) facts = facts.slice(0, room).replace(/\s+\S*$/, "");
  return `${facts}\n${rule}`.trim();
}

function faqKeywords(f: { question?: string; keywords: string[] }): string[] {
  if (f.keywords.length > 0) return f.keywords;
  if (!f.question) return [];
  return f.question
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zàâäéèêëïîôùûüç0-9-]/gi, ""))
    .filter((w) => w.length >= 2)
    .slice(0, 8);
}

export type ReceptionistProfile = {
  organizationId: string;
  /** Twilio number this profile answers — ops-controlled. */
  phoneNumberE164?: string;
  /** Ops switch: only activated profiles answer calls. */
  activated: boolean;
  settings: ProfileSettings;
  updatedBy?: string;
  updatedAt: string;
};

export type ProfileBuildContext = {
  client: ClientAccount;
  env?: NodeJS.ProcessEnv;
  /**
   * What the owner's plan lets the receptionist do. Unset = no plan limits
   * (demo, ops tooling and tests that build a profile directly).
   */
  capabilities?: VoiceCapabilities;
  /** Shorten business facts that are too long instead of refusing them (live load only). */
  trimFacts?: boolean;
};

function slug(name: string, index: number): string {
  const s = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${s || "dept"}-${index + 1}`;
}

/** Turn owner-editable settings + the linked Module A client into a full config. */
export function buildProfileConfig(
  profile: ReceptionistProfile,
  ctx: ProfileBuildContext,
): ReceptionistConfig {
  const { client } = ctx;
  const s = profile.settings;
  const notifications: {
    type: "email" | "sms";
    to?: string;
    toE164?: string;
  }[] = [];
  if (s.notifyEmail) notifications.push({ type: "email", to: s.notifyEmail });
  const sms = s.notifySmsE164 ?? ownerPhone(client);
  if (sms) notifications.push({ type: "sms", toE164: sms });

  const languages = s.languages as ReceptionistLanguage[];
  const mode: CallHandlingMode = s.callHandlingMode ?? "always";
  const knowledge = s.knowledge ?? defaultProfileSettings().knowledge;
  const transfer =
    s.transferSettings ?? defaultProfileSettings().transferSettings;
  const collect = s.collectFields ?? defaultProfileSettings().collectFields;
  const phone = s.phoneSettings ?? defaultPhoneSettings();
  const businessName =
    knowledge.companyName?.trim() || client.contractorDisplayName;
  // Plan limits are applied here, before the prompt is rendered, so the
  // receptionist never promises a transfer, an emergency bridge or a booking
  // the plan does not include. `applyVoicePlanLimits` below is the backstop.
  const caps = ctx.capabilities;
  const canTransfer = caps ? caps.transfer : true;
  const canBridgeEmergency = caps ? caps.emergencyRouting : true;
  const canPhoneBook = caps ? caps.phoneBooking : true;
  const primaryTransfer = canTransfer
    ? phone.humanTransferE164 ||
      transfer.primaryTransferE164 ||
      s.fallbackTransferE164
    : undefined;
  const fallbackTransfer = canTransfer
    ? (primaryTransfer ??
      transfer.secondaryTransferE164 ??
      client.humanReviewPhone ??
      ownerPhone(client))
    : undefined;
  const emergency = canBridgeEmergency
    ? (s.emergencyTransferE164 ?? primaryPhone(client) ?? client.humanReviewPhone)
    : undefined;
  const phoneBooking =
    canPhoneBook && s.appointmentSettings?.phoneBooking === true;
  const tradecatchNumber =
    phone.tradecatchNumberE164 ||
    profile.phoneNumberE164 ||
    client.smsFromNumber;
  const routingPlan = callRoutingForProfile(phone, tradecatchNumber);
  // Loop guard: with carrier forwarding, the contractor's phone forwards to
  // TradeCatch, so no AI transfer, emergency bridge or backup may ring it.
  const safeTarget = (target: string | undefined) =>
    target && routingPlan.blockedTargets.includes(target) ? undefined : target;

  const backupTransfer =
    canTransfer &&
    transfer.secondaryTransferE164 &&
    transfer.secondaryTransferE164 !== fallbackTransfer
      ? safeTarget(transfer.secondaryTransferE164)
      : undefined;
  const additionalTransfers = canTransfer
    ? [...new Set(transfer.additionalTransferE164s ?? [])].filter(
        (n) => safeTarget(n) && n !== fallbackTransfer && n !== backupTransfer,
      )
    : [];

  const businessHours = s.businessHours ?? client.businessHours;
  const timezone = s.timezone ?? client.timezone;
  const systemPrompt = renderPromptTemplate(
    s.systemPrompt ?? DEFAULT_SYSTEM_PROMPT,
    buildPromptValues({
      businessName,
      receptionistName: s.receptionistName,
      services: knowledge.services,
      serviceAreas: knowledge.serviceAreas,
      businessAddress: knowledge.businessAddress,
      businessPhone: knowledge.businessPhone ?? tradecatchNumber,
      emergencyServices: knowledge.emergencyServices,
      emergencyHours: knowledge.emergencyHours,
      hasEmergencyLine: Boolean(emergency),
      appointmentAvailability: knowledge.appointmentAvailability,
      phoneBooking,
      businessHours,
      timezone,
    }),
  );

  const raw: Record<string, unknown> = {
    id: `rc_org_${profile.organizationId}`,
    enabled: mode !== "disabled" && phone.aiEnabled !== false,
    clientAccountId: client.id,
    // Placeholder keeps validation meaningful before ops assigns the number.
    phoneNumberE164: tradecatchNumber,
    businessName,
    receptionistName: s.receptionistName,
    callHandlingMode: mode,
    inboundStrategy: routingPlan.inboundStrategy,
    humanRingTimeoutSeconds: phone.humanRingTimeoutSeconds ?? 25,
    voiceEngine: phone.voiceEngine ?? "gather",
    aiCallMode: phone.aiCallMode,
    aiSchedule: phone.aiCallMode === "custom_schedule" ? phone.aiSchedule : undefined,
    routingMethod: phone.routingMethod,
    ringFirstE164: routingPlan.ringFirstE164,
    callScreening: routingPlan.callScreening,
    personalContacts: (phone.personalContacts ?? []).map((c) => c.e164),
    personalCallPolicy: phone.personalCallPolicy ?? "message",
    // The dashboard sends "" for a message the owner left blank.
    personalCallMessageFr: phone.personalCallMessage?.fr?.trim() || undefined,
    personalCallMessageEn: phone.personalCallMessage?.en?.trim() || undefined,
    personalCallTransferE164: safeTarget(phone.personalCallTransferE164),
    unknownCallerPolicy: phone.unknownCallerPolicy ?? "ai",
    timezone,
    businessHours,
    languages,
    defaultLanguage: languages.includes(s.defaultLanguage)
      ? s.defaultLanguage
      : languages[0],
    voices: {
      fr: s.voiceFr ?? DEFAULT_VOICES.fr,
      en: s.voiceEn ?? DEFAULT_VOICES.en,
    },
    speakingSpeed: s.speakingSpeed,
    services: knowledge.services,
    serviceAreas: knowledge.serviceAreas,
    pricingInfo: knowledge.startingPrices?.trim() || undefined,
    businessAddress: knowledge.businessAddress?.trim() || undefined,
    businessPhone: knowledge.businessPhone?.trim() || undefined,
    greetingFr: s.greetingFr,
    greetingEn: s.greetingEn,
    afterHoursMessageFr: s.afterHoursMessageFr,
    afterHoursMessageEn: s.afterHoursMessageEn,
    personality: stylePersonality(
      s.communicationStyle ?? "professional_friendly",
      s.personality,
    ),
    businessFacts: composeBusinessFacts(knowledge, s.businessFacts, {
      canTransfer,
      maxChars: ctx.trimFacts ? MAX_BUSINESS_FACTS_CHARS : undefined,
    }),
    systemPrompt,
    routing: (canTransfer ? (s.routing ?? []) : [])
      .filter((r) => safeTarget(r.phoneE164))
      .map((r, i) => ({
      id: slug(r.name, i),
      name: r.name,
      phoneE164: r.phoneE164,
      keywords: r.keywords,
    })),
    faqs: (s.faqs ?? []).map((f, i) => ({
      id: `faq-${i + 1}`,
      question: f.question,
      keywords: faqKeywords(f),
      answerFr: f.answerFr,
      answerEn: f.answerEn,
    })),
    urgencyRubric: client.urgencyRubric,
    emergencyTransferE164: safeTarget(emergency),
    fallbackTransferE164: safeTarget(fallbackTransfer),
    backupTransferE164: backupTransfer,
    additionalTransferE164s: additionalTransfers,
    transferMode: transfer.mode ?? "warm",
    transferHours: transfer.transferHours,
    transferTimeoutSeconds: transfer.timeoutSeconds,
    transferConfirmSeconds: transfer.confirmSeconds,
    allowVoicemailOnly: !canTransfer || transfer.failedAction === "voicemail",
    failedTransferAction: transfer.failedAction,
    collectPreferredTime:
      s.collectPreferredTime !== false && collect.preferredDate !== false,
    phoneBooking,
    notifications,
    mutedNotificationChannels: [
      ...(s.notifySmsEnabled === false ? ["sms"] : []),
      ...(s.notifyEmailEnabled === false ? ["email"] : []),
    ],
    emergencyOnlyAlerts: s.notifyEmergencyOnly === true,
    smsFromE164: client.smsFromNumber,
  };
  for (const k of Object.keys(raw)) if (raw[k] === undefined) delete raw[k];

  const config = parseReceptionistConfig(raw);
  const limited = caps ? applyVoicePlanLimits(config, caps) : config;
  return { ...limited, source: "profile" };
}

export type ProfileIssue = { field: string; message: string };

/**
 * Save-time validation: settings shape, dial targets, no transfer loops, and —
 * in production — the same checks the founder config gets.
 */
export function validateProfile(
  profile: ReceptionistProfile,
  ctx: ProfileBuildContext,
):
  | { ok: true; config: ReceptionistConfig }
  | { ok: false; issues: ProfileIssue[] } {
  const issues: ProfileIssue[] = [];
  const own = profile.phoneNumberE164;
  const targets: [string, string | undefined][] = [
    ["emergencyTransferE164", profile.settings.emergencyTransferE164],
    ["fallbackTransferE164", profile.settings.fallbackTransferE164],
    [
      "transferSettings.primaryTransferE164",
      profile.settings.transferSettings?.primaryTransferE164,
    ],
    [
      "transferSettings.secondaryTransferE164",
      profile.settings.transferSettings?.secondaryTransferE164,
    ],
    ...(profile.settings.transferSettings?.additionalTransferE164s ?? []).map(
      (n, i) =>
        [`transferSettings.additionalTransferE164s.${i}`, n] as [string, string],
    ),
    [
      "phoneSettings.humanTransferE164",
      profile.settings.phoneSettings?.humanTransferE164,
    ],
    [
      "phoneSettings.backupTransferE164",
      profile.settings.phoneSettings?.backupTransferE164,
    ],
    [
      "phoneSettings.contractorPhoneE164",
      profile.settings.phoneSettings?.contractorPhoneE164,
    ],
    [
      "phoneSettings.personalCallTransferE164",
      profile.settings.phoneSettings?.personalCallTransferE164,
    ],
    ...profile.settings.routing.map(
      (r, i) => [`routing.${i}.phoneE164`, r.phoneE164] as [string, string],
    ),
  ];
  for (const [field, phone] of targets) {
    if (own && phone && phone === own) {
      issues.push({
        field,
        message:
          "cannot be the number the receptionist answers (transfer loop)",
      });
    }
  }
  const names = new Set<string>();
  profile.settings.routing.forEach((r, i) => {
    const key = r.name.toLowerCase();
    if (names.has(key))
      issues.push({
        field: `routing.${i}.name`,
        message: "duplicate department name",
      });
    names.add(key);
  });
  if (issues.length > 0) return { ok: false, issues };

  let config: ReceptionistConfig;
  try {
    config = buildProfileConfig(profile, ctx);
  } catch (err) {
    return {
      ok: false,
      issues: [
        {
          field: "profile",
          message: err instanceof Error ? err.message : String(err),
        },
      ],
    };
  }
  const env = ctx.env ?? process.env;
  if (env.NODE_ENV === "production" && env.MISSED_CALL_ALLOW_DEMO !== "1") {
    const v = validateReceptionistConfig(config);
    if (!v.ok)
      return {
        ok: false,
        issues: v.errors.map((message) => ({ field: "profile", message })),
      };
  }
  return { ok: true, config };
}

/** Dial targets that would ring the line itself, and repeated departments, taken out. */
function withoutUnsafeTargets(profile: ReceptionistProfile): ProfileSettings {
  const s = profile.settings;
  const usable = (n: string | undefined) =>
    n && n !== profile.phoneNumberE164 && !isReservedDemoPhone(n) ? n : undefined;
  const names = new Set<string>();
  const phone = s.phoneSettings;
  const transfer = s.transferSettings;
  return {
    ...s,
    emergencyTransferE164: usable(s.emergencyTransferE164),
    fallbackTransferE164: usable(s.fallbackTransferE164),
    ...(transfer
      ? {
          transferSettings: {
            ...transfer,
            primaryTransferE164: usable(transfer.primaryTransferE164),
            secondaryTransferE164: usable(transfer.secondaryTransferE164),
            additionalTransferE164s: transfer.additionalTransferE164s?.filter(usable),
          },
        }
      : {}),
    ...(phone
      ? {
          phoneSettings: {
            ...phone,
            humanTransferE164: usable(phone.humanTransferE164),
            backupTransferE164: usable(phone.backupTransferE164),
            contractorPhoneE164: usable(phone.contractorPhoneE164),
            personalCallTransferE164: usable(phone.personalCallTransferE164),
          },
        }
      : {}),
    routing: (s.routing ?? []).filter((r) => {
      const key = r.name.toLowerCase();
      if (!usable(r.phoneE164) || names.has(key)) return false;
      names.add(key);
      return true;
    }),
  };
}

/**
 * The config an activated line answers with. Settings are refused when they are
 * saved, but they can stop fitting later without anyone saving them: a plan
 * change, a feature switch, a stricter rule. Refusing them here would leave the
 * business's customers with nobody on the line, so the line is kept answering
 * with the closest safe version and `degraded` says what no longer fits.
 *
 * 1. exactly what was saved;
 * 2. the same, with long facts shortened, unsafe dial targets removed and a
 *    message taken when there is nobody to transfer to;
 * 3. the bare minimum: the business's name, hours, languages, phone rules and
 *    alerts, taking messages only.
 */
export function loadableProfileConfig(
  profile: ReceptionistProfile,
  ctx: ProfileBuildContext,
):
  | { ok: true; config: ReceptionistConfig; degraded?: ProfileIssue[] }
  | { ok: false; issues: ProfileIssue[] } {
  const strict = validateProfile(profile, ctx);
  if (strict.ok) return strict;

  const env = ctx.env ?? process.env;
  const demoAllowed =
    env.NODE_ENV !== "production" || env.MISSED_CALL_ALLOW_DEMO === "1";
  const answerable = (config: ReceptionistConfig) =>
    demoAllowed ||
    !(
      isReservedDemoPhone(config.phoneNumberE164) ||
      (config.smsFromE164 && isReservedDemoPhone(config.smsFromE164))
    );

  const settings = withoutUnsafeTargets(profile);
  const fallback = defaultProfileSettings();
  const attempts: [ReceptionistProfile, ProfileBuildContext][] = [
    [{ ...profile, settings }, { ...ctx, trimFacts: true }],
    [
      {
        ...profile,
        settings: {
          ...fallback,
          languages: settings.languages,
          defaultLanguage: settings.defaultLanguage,
          timezone: settings.timezone,
          businessHours: settings.businessHours,
          callHandlingMode: settings.callHandlingMode,
          phoneSettings: settings.phoneSettings,
          notifyEmail: settings.notifyEmail,
          notifySmsE164: settings.notifySmsE164,
          notifyEmailEnabled: settings.notifyEmailEnabled,
          notifySmsEnabled: settings.notifySmsEnabled,
          notifyEmergencyOnly: settings.notifyEmergencyOnly,
          knowledge: {
            ...fallback.knowledge,
            companyName: settings.knowledge?.companyName,
          },
        },
      },
      {
        ...ctx,
        trimFacts: true,
        capabilities: {
          voice: true,
          transcripts: true,
          immediateAnswering: true,
          customSchedules: true,
          ...ctx.capabilities,
          phoneBooking: false,
          transfer: false,
          emergencyRouting: false,
        },
      },
    ],
  ];
  for (const [candidate, context] of attempts) {
    try {
      const built = buildProfileConfig(candidate, context);
      // The linked client's own numbers can be unusable too.
      const config: ReceptionistConfig = {
        ...built,
        allowVoicemailOnly: true,
        ...(demoAllowed
          ? {}
          : {
              emergencyTransferE164: realNumber(built.emergencyTransferE164),
              fallbackTransferE164: realNumber(built.fallbackTransferE164),
              notifications: built.notifications.filter(
                (n) => n.type !== "sms" || realNumber(n.toE164),
              ),
            }),
      };
      if (answerable(config)) return { ok: true, config, degraded: strict.issues };
    } catch {
      // Try the next, plainer version.
    }
  }
  return strict;
}

function realNumber(phone: string | undefined): string | undefined {
  return phone && !isReservedDemoPhone(phone) ? phone : undefined;
}
