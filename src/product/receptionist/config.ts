import { z } from "zod";
import { isValidTimeZone } from "@/lib/time-zone";
import { byDaySchema, closuresSchema } from "@/product/business-hours/model";
import { AI_CALL_MODES, aiScheduleSchema } from "@/product/telephony/coverage";
export { isReservedDemoPhone } from "@/product/missed-call/client-config";
import { isReservedDemoPhone } from "@/product/missed-call/client-config";
import type { ClientAccount } from "@/product/missed-call/types";
import { defaultUrgencyRubric } from "@/product/missed-call/urgency";
import { receptionistNameOrDefault } from "./persona";
import { ownerPhone, primaryPhone } from "./roster-phones";
import type { ReceptionistConfig } from "./types";

/** Longest business-facts text a config may carry. */
export const MAX_BUSINESS_FACTS_CHARS = 4000;

const E164_PHONE = /^\+[1-9]\d{7,14}$/;
const HH_MM_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const e164 = z
  .string()
  .trim()
  .regex(E164_PHONE, "must be an E.164 phone number");

const notificationChannelSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("email"), to: z.string().email() }),
  z.object({ type: z.literal("sms"), toE164: e164 }),
  z.object({
    type: z.literal("webhook"),
    url: z.string().url(),
    secret: z.string().min(8).optional(),
  }),
]);

export const DEFAULT_VOICES = {
  fr: "Polly.Gabrielle-Neural",
  en: "Polly.Joanna-Neural",
} as const;

/**
 * Zod schema for RECEPTIONIST_CONFIG_JSON (one object or an array of objects).
 * Every optional field has a conservative default so a minimal config works.
 */
export const receptionistConfigSchema = z.object({
  id: z.string().min(1),
  enabled: z.boolean().default(true),
  clientAccountId: z.string().min(1),
  phoneNumberE164: e164,
  businessName: z.string().min(1),
  receptionistName: z.string().trim().min(1).max(60).optional(),
  callHandlingMode: z
    .enum(["always", "business_hours", "after_hours", "overflow", "disabled"])
    .default("always"),
  inboundStrategy: z.enum(["ai_first", "human_first"]).default("ai_first"),
  humanRingTimeoutSeconds: z.number().int().min(10).max(60).default(25),
  voiceEngine: z
    .enum(["gather", "conversation_relay", "livekit"])
    .default("gather"),
  /** Owner's AI Call Handling choice; unset on founder/env configs. */
  aiCallMode: z.enum(AI_CALL_MODES).optional(),
  aiSchedule: aiScheduleSchema.optional(),
  routingMethod: z.enum(["tradecatch_number", "carrier_forwarding"]).optional(),
  /** The contractor's own phone, rung before the AI in missed-calls-only. */
  ringFirstE164: e164.optional(),
  /** Ask whoever answers the ring-first leg to press 1 (voicemail cannot). */
  callScreening: z.boolean().default(false),
  /** Callers who never reach the AI (E.164). Server-side only. */
  personalContacts: z.array(e164).max(50).default([]),
  personalCallPolicy: z.enum(["message", "transfer", "end"]).default("message"),
  personalCallMessageFr: z.string().trim().min(1).max(300).optional(),
  personalCallMessageEn: z.string().trim().min(1).max(300).optional(),
  personalCallTransferE164: e164.optional(),
  unknownCallerPolicy: z.enum(["ai", "message"]).default("ai"),
  timezone: z
    .string()
    .min(1)
    .refine(isValidTimeZone, "must be a valid IANA time zone")
    .default("America/Toronto"),
  businessHours: z
    .object({
      start: z.string().regex(HH_MM_TIME, "must use 24-hour HH:MM"),
      end: z.string().regex(HH_MM_TIME, "must use 24-hour HH:MM"),
      days: z.array(z.number().int().min(0).max(6)).min(1),
      byDay: byDaySchema.optional(),
      closures: closuresSchema.optional(),
    })
    .default({ start: "08:00", end: "17:00", days: [1, 2, 3, 4, 5] }),
  languages: z
    .array(z.enum(["fr", "en"]))
    .min(1)
    .default(["fr", "en"]),
  defaultLanguage: z.enum(["fr", "en"]).default("fr"),
  voices: z
    .object({ fr: z.string().min(1), en: z.string().min(1) })
    .default({ ...DEFAULT_VOICES }),
  speakingSpeed: z.enum(["slow", "normal", "fast"]).default("normal"),
  greetingFr: z.string().min(1).optional(),
  greetingEn: z.string().min(1).optional(),
  afterHoursMessageFr: z.string().min(1).optional(),
  afterHoursMessageEn: z.string().min(1).optional(),
  afterHoursMode: z
    .enum(["take_message", "take_message_emergency_transfer"])
    .default("take_message_emergency_transfer"),
  personality: z.string().max(2000).optional(),
  businessFacts: z.string().max(MAX_BUSINESS_FACTS_CHARS).optional(),
  services: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
  serviceAreas: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
  pricingInfo: z.string().trim().max(500).optional(),
  /** The business's public address and phone, as callers should receive them by text. */
  businessAddress: z.string().trim().max(200).optional(),
  businessPhone: z.string().trim().max(40).optional(),
  systemPrompt: z.string().max(40_000).optional(),
  routing: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        phoneE164: e164,
        keywords: z.array(z.string().min(2)).default([]),
        description: z.string().optional(),
      }),
    )
    .default([]),
  emergencyTransferE164: e164.optional(),
  fallbackTransferE164: e164.optional(),
  backupTransferE164: e164.optional(),
  additionalTransferE164s: z.array(e164).max(2).optional(),
  transferMode: z.enum(["warm", "cold"]).optional(),
  transferConfirmSeconds: z.number().int().min(15).max(120).optional(),
  /** Env/demo default keeps after-hours transfers off; profiles override. */
  transferHours: z.enum(["always", "business_hours"]).default("business_hours"),
  transferTimeoutSeconds: z.number().int().min(10).max(120).default(30),
  allowVoicemailOnly: z.boolean().default(false),
  failedTransferAction: z
    .enum(["take_message", "urgent_lead", "voicemail"])
    .optional(),
  faqs: z
    .array(
      z.object({
        id: z.string().min(1),
        keywords: z.array(z.string().min(2)).min(1),
        question: z.string().optional(),
        answerFr: z.string().min(1),
        answerEn: z.string().min(1),
      }),
    )
    .default([]),
  urgencyRubric: z
    .array(
      z.object({
        id: z.string(),
        level: z.enum(["routine", "priority", "critical"]),
        keywordsFr: z.array(z.string()),
        keywordsEn: z.array(z.string()),
      }),
    )
    .optional(),
  collectPreferredTime: z.boolean().default(true),
  phoneBooking: z.boolean().default(false),
  maxTurns: z.number().int().min(3).max(30).default(12),
  notifications: z.array(notificationChannelSchema).default([]),
  /** Owner choice: only emergency calls produce a summary SMS/email. */
  emergencyOnlyAlerts: z.boolean().default(false),
  /** Channels the owner switched off. They stay configured (and the profile valid) but send nothing. */
  mutedNotificationChannels: z.array(z.enum(["sms", "email"])).default([]),
  smsFromE164: e164.optional(),
  smsRecoveryOnIncomplete: z.boolean().default(true),
  transcriptRetentionDays: z.number().int().min(1).max(730).default(90),
});

export type ReceptionistConfigInput = z.input<typeof receptionistConfigSchema>;

/**
 * Default greetings. They only introduce the business: the engine asks the
 * opening question itself (after the language window), so a greeting that
 * already ended in "How can I help you?" would be followed by a second one.
 * The receptionist presents itself as the business's receptionist and does not
 * open with an announcement about being automated; it answers honestly if asked.
 */
export function defaultGreetings(
  businessName: string,
  receptionistName?: string,
) {
  const name = receptionistNameOrDefault(receptionistName);
  // "Nord Inc." already ends in a period: the sentence adds only one.
  const business = businessName.trim().replace(/\.+$/, "");
  // "Bonjour, ici Lucie de Plomberie Nord." + the opening question
  // "Comment puis-je vous aider ?" (see openingQuestion in prompts.ts).
  const greetingFr = `Bonjour, ici ${name} de ${business}.`;
  // "Hello, this is Lucie from Nord Plumbing." + "How can I help you?"
  const greetingEn = `Hello, this is ${name} from ${business}.`;
  return {
    greetingFr,
    greetingEn,
    afterHoursMessageFr: `Nos bureaux sont présentement fermés, mais je peux prendre votre demande et l'équipe vous rappellera dès l'ouverture.`,
    afterHoursMessageEn: `Our office is currently closed, but I can take your request and the team will call you back when we open.`,
  };
}

/** Parse + fill defaults. Throws a readable error on invalid input. */
export function parseReceptionistConfig(input: unknown): ReceptionistConfig {
  const parsed = receptionistConfigSchema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ");
    throw new Error(`[receptionist] Invalid config: ${issues}`);
  }
  const c = parsed.data;
  const defaults = defaultGreetings(c.businessName, c.receptionistName);
  const languages = Array.from(new Set(c.languages));
  return {
    ...c,
    languages,
    defaultLanguage: languages.includes(c.defaultLanguage)
      ? c.defaultLanguage
      : languages[0]!,
    greetingFr: c.greetingFr ?? defaults.greetingFr,
    greetingEn: c.greetingEn ?? defaults.greetingEn,
    afterHoursMessageFr: c.afterHoursMessageFr ?? defaults.afterHoursMessageFr,
    afterHoursMessageEn: c.afterHoursMessageEn ?? defaults.afterHoursMessageEn,
    urgencyRubric: c.urgencyRubric ?? defaultUrgencyRubric(),
  };
}

export function parseReceptionistConfigJson(raw: string): ReceptionistConfig[] {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error(
      "[receptionist] RECEPTIONIST_CONFIG_JSON is not valid JSON",
    );
  }
  const list = Array.isArray(json) ? json : [json];
  return list.map((entry) => parseReceptionistConfig(entry));
}

/** Production checks: real numbers and an explicit, reachable fallback. */
export function validateReceptionistConfig(config: ReceptionistConfig): {
  ok: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const phones: [string, string | undefined][] = [
    ["phoneNumberE164", config.phoneNumberE164],
    ["emergencyTransferE164", config.emergencyTransferE164],
    ["fallbackTransferE164", config.fallbackTransferE164],
    ["backupTransferE164", config.backupTransferE164],
    ...(config.additionalTransferE164s ?? []).map(
      (n) => ["additionalTransferE164s", n] as [string, string],
    ),
    ["smsFromE164", config.smsFromE164],
    ...config.routing.map(
      (r) => [`routing.${r.id}`, r.phoneE164] as [string, string],
    ),
    ...config.notifications
      .filter((n) => n.type === "sms")
      .map((n) => ["notifications.sms", n.toE164] as [string, string]),
  ];
  for (const [label, phone] of phones) {
    if (phone && isReservedDemoPhone(phone)) {
      errors.push(`${label} is a reserved demo number`);
    }
  }
  const emailVoicemail =
    config.allowVoicemailOnly === true &&
    config.notifications.some((channel) => channel.type === "email");
  if (
    !config.emergencyTransferE164 &&
    !config.fallbackTransferE164 &&
    !emailVoicemail
  ) {
    errors.push(
      "A live human transfer number is required, or explicitly enable allowVoicemailOnly with an email notification channel",
    );
  }
  if (config.notifications.length === 0) {
    errors.push("at least one notification channel is required");
  }
  const ids = new Set<string>();
  for (const r of config.routing) {
    if (ids.has(r.id)) errors.push(`duplicate routing id ${r.id}`);
    ids.add(r.id);
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Derive a working receptionist profile from the Module A client so a pilot
 * can switch the number's Voice URL without writing a full JSON config.
 */
export function deriveConfigFromClient(
  client: ClientAccount,
  env: NodeJS.ProcessEnv = process.env,
): ReceptionistConfig {
  const notifications: ReceptionistConfigInput["notifications"] = [];
  const notifyEmail =
    env.RECEPTIONIST_NOTIFY_EMAIL?.trim() || env.RESEND_NOTIFY_EMAIL?.trim();
  if (notifyEmail) notifications.push({ type: "email", to: notifyEmail });
  const notifySms = env.RECEPTIONIST_NOTIFY_SMS?.trim() || ownerPhone(client);
  if (notifySms) notifications.push({ type: "sms", toE164: notifySms });
  const webhook = env.RECEPTIONIST_WEBHOOK_URL?.trim();
  if (webhook) {
    notifications.push({
      type: "webhook",
      url: webhook,
      secret: env.RECEPTIONIST_WEBHOOK_SECRET?.trim() || undefined,
    });
  }

  return parseReceptionistConfig({
    id: `rc_${client.id}`,
    clientAccountId: client.id,
    phoneNumberE164:
      env.RECEPTIONIST_PHONE_NUMBER?.trim() || client.smsFromNumber,
    businessName: client.contractorDisplayName,
    timezone: client.timezone,
    businessHours: client.businessHours,
    urgencyRubric: client.urgencyRubric,
    emergencyTransferE164:
      env.RECEPTIONIST_EMERGENCY_PHONE?.trim() ||
      primaryPhone(client) ||
      client.humanReviewPhone,
    fallbackTransferE164:
      env.RECEPTIONIST_FALLBACK_PHONE?.trim() ||
      client.humanReviewPhone ||
      ownerPhone(client),
    notifications,
    smsFromE164: client.smsFromNumber,
  });
}

/**
 * Load receptionist configs:
 * 1. RECEPTIONIST_CONFIG_JSON (object or array) — full control.
 * 2. RECEPTIONIST_ENABLED=1 — derive one profile from the Module A client.
 * Production validates every config and refuses demo numbers.
 */
export function loadReceptionistConfigsFromEnv(
  client: ClientAccount | null,
  env: NodeJS.ProcessEnv = process.env,
): ReceptionistConfig[] {
  const isProd = env.NODE_ENV === "production";
  let configs: ReceptionistConfig[] = [];

  if (env.RECEPTIONIST_CONFIG_JSON?.trim()) {
    configs = parseReceptionistConfigJson(env.RECEPTIONIST_CONFIG_JSON);
  } else if (env.RECEPTIONIST_ENABLED === "1" && client) {
    configs = [deriveConfigFromClient(client, env)];
  }

  const allowDemo =
    env.MISSED_CALL_ALLOW_DEMO === "1" ||
    env.TRADECATCH_ENV?.trim().toLowerCase() === "staging";
  if (isProd && !allowDemo) {
    for (const config of configs) {
      const v = validateReceptionistConfig(config);
      if (!v.ok) {
        throw new Error(
          `[receptionist] Invalid production config ${config.id}: ${v.errors.join("; ")}`,
        );
      }
    }
  }
  return configs;
}
