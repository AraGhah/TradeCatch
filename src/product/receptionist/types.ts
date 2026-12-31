/**
 * AI Receptionist — inbound call answering domain types.
 *
 * Design notes:
 * - One `ReceptionistConfig` per answered phone number (business profile,
 *   greeting, hours, routing targets, FAQ, notification channels) — the same
 *   "one YAML per business" idea as kirklandsig/AIReceptionist, validated with Zod.
 * - Call control is expressed as provider-neutral voice verbs (say / gather /
 *   dial / record / hangup), the model used by Fonoster voice apps, and rendered
 *   to TwiML for Twilio (see `voice.ts`).
 */

import type { BusinessHours } from "@/product/business-hours/model";
import type { AiCallMode, AiSchedule } from "@/product/telephony/types";
import type {
  UrgencyClassification,
  UrgencyRubricEntry,
} from "@/product/missed-call/types";

export type ReceptionistLanguage = "fr" | "en";

/** Owner-chosen pace of the synthesized voice (see speech-style.ts). */
export type SpeakingSpeed = "slow" | "normal" | "fast";

export type RoutingTarget = {
  id: string;
  /** Spoken name, e.g. "Facturation" / "Billing" / "Marc". */
  name: string;
  phoneE164: string;
  /** Caller phrases that route here (FR + EN). */
  keywords: string[];
  description?: string;
};

export type FaqEntry = {
  id: string;
  /** Phrases that trigger this answer in the rule brain (FR + EN). */
  keywords: string[];
  question?: string;
  answerFr: string;
  answerEn: string;
};

export type NotificationChannel =
  | { type: "email"; to: string }
  | { type: "sms"; toE164: string }
  | { type: "webhook"; url: string; secret?: string };

export type AfterHoursMode =
  /** Answer, collect the request, promise a callback during business hours. */
  | "take_message"
  /** Same as take_message but still bridges critical emergencies live. */
  | "take_message_emergency_transfer";

/**
 * When the AI answers inbound calls. Overflow is configured here; live forward
 * wiring lands in Task 4 (telephony). Until then overflow behaves like always.
 */
export type CallHandlingMode =
  "always" | "business_hours" | "after_hours" | "overflow" | "disabled";

export type ReceptionistConfig = {
  id: string;
  /**
   * "profile" = built from an organization's editable profile (multi-tenant);
   * unset / "env" = founder-managed env config.
   */
  source?: "env" | "profile";
  enabled: boolean;
  /** Links calls to Module A (missed-call) client + SaaS org. */
  clientAccountId: string;
  /** Twilio number callers dial — used to resolve the config on inbound calls. */
  phoneNumberE164: string;
  businessName: string;
  /** Spoken AI identity, e.g. "Sophie". */
  receptionistName?: string;
  /** Owner-configured when the AI should answer. */
  callHandlingMode: CallHandlingMode;
  /** Ring contractor first, then AI (Task 4). */
  inboundStrategy: "ai_first" | "human_first";
  /** Seconds to ring the human on overflow / human_first. */
  humanRingTimeoutSeconds: number;
  /**
   * gather (TwiML), conversation_relay (Twilio ConversationRelay), or livekit
   * (SIP hand-off to the LiveKit voice agent).
   */
  voiceEngine: "gather" | "conversation_relay" | "livekit";
  /** Owner's AI Call Handling choice. Unset for founder/env configs. */
  aiCallMode?: AiCallMode;
  /** The owner's own answering rules, read only in custom_schedule mode. */
  aiSchedule?: AiSchedule;
  routingMethod?: "tradecatch_number" | "carrier_forwarding";
  /**
   * The contractor's own phone, rung before the AI in missed-calls-only. It
   * is the owner's phone, not an AI transfer, so plan limits keep it.
   */
  ringFirstE164?: string;
  /** Whoever answers the ring-first leg must press 1 (voicemail cannot). */
  callScreening?: boolean;
  /** Personal callers who never reach the AI. Never sent to the voice agent. */
  personalContacts?: string[];
  personalCallPolicy?: "message" | "transfer" | "end";
  personalCallMessageFr?: string;
  personalCallMessageEn?: string;
  personalCallTransferE164?: string;
  /** Withheld / blocked caller IDs. */
  unknownCallerPolicy?: "ai" | "message";
  timezone: string;
  businessHours: BusinessHours;
  languages: ReceptionistLanguage[];
  defaultLanguage: ReceptionistLanguage;
  /** Twilio <Say> voices, e.g. Polly.Gabrielle-Neural (fr-CA) / Polly.Joanna-Neural. */
  voices: { fr: string; en: string };
  /** Pace of the synthesized voice. Unset = "normal". */
  speakingSpeed?: SpeakingSpeed;
  greetingFr: string;
  greetingEn: string;
  afterHoursMessageFr: string;
  afterHoursMessageEn: string;
  afterHoursMode: AfterHoursMode;
  /** Free-form tone/personality instructions for the LLM brain. */
  personality?: string;
  /** Short business facts the LLM may use (services, service area…). */
  businessFacts?: string;
  /**
   * Services the business really offers, as the owner wrote them. Used to say
   * "we don't do that" instead of taking a request nobody can serve. Empty
   * means unknown, never "offers nothing".
   */
  services?: string[];
  /** Cities / regions served, as the owner wrote them. */
  serviceAreas?: string[];
  /**
   * Prices the owner approved to be read out ("Estimates are free; service
   * calls from $89"). Unset = no price may be stated.
   */
  pricingInfo?: string;
  /** The business's public address, as owners entered it. */
  businessAddress?: string;
  /** The business's public phone, as callers should hear or receive it. */
  businessPhone?: string;
  /**
   * The business's rendered system prompt (template + its own details). Set
   * for tenant profiles; unset for founder env configs, which keep the
   * built-in prompt.
   */
  systemPrompt?: string;
  routing: RoutingTarget[];
  /** Live bridge for critical emergencies (gas, fire, flood…). */
  emergencyTransferE164?: string;
  /** Human fallback when the agent fails or the caller asks for a person. */
  fallbackTransferE164?: string;
  /**
   * Second person to try when the fallback line is busy, unanswered or
   * declines (owner's "secondary transfer number"). Never dialed first.
   */
  backupTransferE164?: string;
  /** Further backup numbers, in order, after `backupTransferE164`. */
  additionalTransferE164s?: string[];
  /**
   * How the voice agent hands a caller over. `warm` (default): the person hears
   * a summary and accepts first. `cold`: their phone rings straight into the call.
   */
  transferMode?: "warm" | "cold";
  /** Warm only: how long the person has to accept after picking up (15–120). */
  transferConfirmSeconds?: number;
  /**
   * When normal transfers may ring. `business_hours` (default for env configs)
   * refuses after hours; `always` keeps transferring when a number exists.
   * Owner profiles copy `transferSettings.transferHours`.
   */
  transferHours?: "always" | "business_hours";
  /**
   * How long an explicit transfer `<Dial>` rings before no-answer fallback.
   * Owner profiles copy `transferSettings.timeoutSeconds` (10–120).
   */
  transferTimeoutSeconds?: number;
  /** Explicit opt-in to voicemail + email while no live transfer line exists. */
  allowVoicemailOnly?: boolean;
  /**
   * Set only by `applyVoicePlanLimits`: whether the subscription plan (and the
   * call-transfer launch flag) lets this business's calls reach a person. Unset
   * for configs built without a plan (founder env configs, demos, tests), which
   * keep their previous behaviour. Never read from saved settings or JSON.
   */
  transferEntitled?: boolean;
  /** Owner setting: what the voice agent does when a transfer is not answered. */
  failedTransferAction?: "take_message" | "urgent_lead" | "voicemail";
  faqs: FaqEntry[];
  urgencyRubric: UrgencyRubricEntry[];
  /** Ask the caller for a preferred appointment window. */
  collectPreferredTime: boolean;
  /**
   * Owner opt-in: offer real open times and reserve one during the call.
   * Off (default) = the call only captures a requested window for the team.
   */
  phoneBooking?: boolean;
  /**
   * Plan flag: include the full transcript in the owner's call email. Unset =
   * included (founder/env configs); false on plans without full transcripts.
   */
  transcriptsEnabled?: boolean;
  /** Hard cap on caller turns before the agent wraps up with a message. */
  maxTurns: number;
  notifications: NotificationChannel[];
  /** When true, ordinary calls send no summary; emergencies still alert immediately. */
  emergencyOnlyAlerts?: boolean;
  /** Owner-muted channels: kept in `notifications` but never sent to. */
  mutedNotificationChannels?: ("sms" | "email")[];
  /** SMS "from" number for owner notifications (defaults to phoneNumberE164). */
  smsFromE164?: string;
  /**
   * When the caller hangs up before leaving usable details, hand the call to
   * Module A so the missed-call SMS recovery flow can follow up by text.
   */
  smsRecoveryOnIncomplete: boolean;
  /** Days before transcripts/slot PII are purged by the retention tick. */
  transcriptRetentionDays: number;
  /**
   * Business privacy setting: the failure fallback may record a voicemail
   * (after telling the caller). false = no audio is recorded; the caller is
   * asked to call back instead. Unset = allowed (founder/env configs).
   */
  callRecordingEnabled?: boolean;
  /**
   * Business privacy setting: keep the call transcript after the summary is
   * built and sent. false = the turns are dropped when the call is finalized;
   * the summary and caller details stay. Unset = kept.
   */
  saveCallTranscripts?: boolean;
};

export type CallStep =
  | "language"
  | "reason"
  /** One question about the size/kind of job, asked once for known trades. */
  | "scope"
  | "name"
  | "address"
  | "callback"
  | "callback_number"
  | "preferred_time"
  /** Open times were read out; waiting for the caller to choose one. */
  | "offer_slot"
  /** The request was read back; waiting for "yes" or a correction. */
  | "confirm"
  /** The caller said the recap was wrong; waiting for what to fix. */
  | "correction"
  | "anything_else"
  | "voicemail"
  | "done";

export type CallIntent =
  | "service_request"
  | "appointment"
  | "faq"
  | "transfer"
  | "message"
  | "emergency"
  | "other";

export type CallStatus =
  "in_progress" | "transferring" | "completed" | "failed";

export type CallOutcome =
  | "message_taken"
  /** A time was captured for the team to confirm — nothing was reserved. */
  | "appointment_requested"
  /** The scheduling backend reserved the slot while the caller was on the line. */
  | "appointment_booked"
  | "transferred"
  | "emergency_transferred"
  | "faq_answered"
  | "voicemail"
  | "caller_hung_up"
  | "failed";

export type CallSlots = {
  callerName?: string;
  serviceAddress?: string;
  /** City or area only, when the caller gave that but not a street address yet. */
  location?: string;
  /** The trade the caller needs, in the caller's own words ("painting", "plomberie"). */
  service?: string;
  /** What part of the property the job concerns ("kitchen", "la salle de bain"). */
  project?: string;
  email?: string;
  issue?: string;
  callbackE164?: string;
  preferredTime?: string;
  /** Free-form message when the caller only wants to leave a note. */
  message?: string;
};

/** An open time read to the caller. `label` is already in the call language. */
export type OfferedSlot = {
  startAt: string;
  endAt: string;
  label: string;
};

/**
 * Phone-booking state for one call. `booked` is set only after the scheduling
 * backend returned a confirmed reservation; everything else is a request.
 */
export type CallBooking = {
  status: "offering" | "booked" | "requested";
  serviceId?: string;
  serviceName?: string;
  /** Business-local zone the labels were rendered in. */
  timezone: string;
  offered: OfferedSlot[];
  /** How many lists of times were read out (capped). */
  rounds: number;
  /** Answers that matched no offered time. */
  misses: number;
  appointmentId?: string;
  startAt?: string;
  label?: string;
  /** Why the call fell back to a request, when it did. */
  fallbackReason?: string;
};

export type CallTurn = {
  at: string;
  speaker: "caller" | "agent" | "system";
  text: string;
  /** ASR confidence (0–1) when the provider reports it. */
  confidence?: number;
  /** Agent action taken on this turn (ask / transfer / end_call …). */
  action?: string;
  /** Which brain produced the agent turn. */
  brain?: "rules" | "llm" | "guardrail";
};

export type TransferAttempt = {
  at: string;
  targetId: string;
  targetName: string;
  phoneE164: string;
  reason:
    | "caller_request"
    | "emergency"
    | "fallback"
    | "overflow_ring"
    | "human_first"
    /** An excluded personal contact sent to the owner's chosen line. */
    | "personal_contact";
  status: "dialing" | "completed" | "no_answer" | "busy" | "failed";
  /** After a failed overflow/human_first ring, continue into the AI. */
  continueWithAi?: boolean;
  /**
   * Voice agent only: a person was heard accepting the call (screened
   * transfer). A completed SIP REFER leaves this false: the carrier took the
   * call, but a voicemail could have answered it.
   */
  answerConfirmed?: boolean;
  /** Voice agent only: how the call was handed over. */
  mechanism?: "warm" | "blind" | "bridge";
  /** Voice agent only: why it did not connect ("voicemail", "declined"…). */
  failure?: string;
  sipStatus?: number;
  /** From the first ring to the person accepting, or to the failure. */
  connectSeconds?: number;
  /** How long the caller and the person then talked. */
  talkSeconds?: number;
};

/** The caller asked to be called back: when it suits them and why, in their words. */
export type CallbackRequest = { preferredTime?: string; reason?: string };

/**
 * Routing facts for one call. `quiet` means another part of the system
 * already owns the follow-up (the contractor took the call, the LiveKit agent
 * reports its own conversation, or the caller is a personal contact), so
 * finalization sends no summary, no SMS recovery and no CRM sync.
 */
export type CallRouting = {
  mode?: AiCallMode;
  method?: "tradecatch_number" | "carrier_forwarding";
  /** The ring-first leg asked whoever answered to press 1. */
  screened?: boolean;
  /** The contractor pressed 1 on the ring-first leg. */
  acceptedAt?: string;
  /** Why a completed ring-first leg was not treated as answered. */
  ringResult?: "accepted" | "voicemail_or_unscreened" | "no_answer" | "busy" | "failed";
  handoff?: {
    target: "livekit";
    status: "dialing" | "connected" | "failed";
    at: string;
    /**
     * Why it failed: the agent never picked up (`no_answer`, also busy or
     * refused), picked up and hung up at once (`dropped`), the caller left
     * first (`caller_left`, proves nothing), or it was not tried because the
     * agent had just failed on an earlier call (`skipped`).
     */
    failure?: "no_answer" | "dropped" | "caller_left" | "skipped";
  };
  callerPolicy?:
    | "personal_message"
    | "personal_transfer"
    | "personal_end"
    | "unknown_message";
  /** Carrier-supplied original destination, when Twilio passes it. */
  forwardedFrom?: string;
  quiet?: boolean;
};

export type NotificationDelivery = {
  at: string;
  channel: NotificationChannel["type"];
  ok: boolean;
  detail?: string;
  /** Masked recipient (never the full number/address): tells recipients apart. */
  to?: string;
  /** 1 for the first delivery, counting up for each retry. */
  attempt?: number;
  /** False when resending cannot help or could duplicate (invalid number, unknown outcome). */
  retryable?: boolean;
};

/** Bookkeeping for the notification retry job; one claim per attempt. */
export type NotificationRetryState = {
  attempts: number;
  lastAttemptAt: string;
};

/**
 * What TradeCatch already knows about this caller (owner-facing only — never
 * spoken to the caller, since caller ID can be spoofed).
 */
export type CallContext = {
  websiteLeadId?: string;
  websiteLeadName?: string;
  websiteLeadService?: string;
  websiteLeadAt?: string;
  /** Earlier AI-answered calls from this number for the same business. */
  priorCalls: number;
};

export type CallSummary = {
  headline: string;
  language: ReceptionistLanguage;
  intent: CallIntent;
  outcome: CallOutcome;
  urgency: UrgencyClassification["level"] | "unknown";
  /** The caller's own words that set the urgency, when they said something about it. */
  urgencyReason?: string;
  callerE164: string;
  callerName?: string;
  callbackE164?: string;
  serviceAddress?: string;
  /** City or area, when that is all the caller gave (or in addition to the street address). */
  location?: string;
  /** The caller's own email, only if they offered it. */
  email?: string;
  issue?: string;
  preferredTime?: string;
  /** Present when the call went through phone booking. */
  appointment?: {
    status: "booked" | "requested";
    startAt?: string;
    label?: string;
    appointmentId?: string;
    serviceName?: string;
    /** Why a requested appointment is not booked (the booking's fallback reason). */
    notBookedReason?: string;
  };
  message?: string;
  transferredTo?: string;
  /** A person was heard accepting the call, so nobody has to call back. */
  answeredByTeam?: boolean;
  callbackRequest?: CallbackRequest;
  afterHours: boolean;
  durationSeconds?: number;
  nextStep: string;
  /** Human-readable "known contact" line, when the caller is already in the CRM. */
  knownContact?: string;
  /** Optional LLM prose summary — never replaces the structured fields. */
  aiSummary?: string;
};

/** What the receptionist already did on this call, so it never does it twice. */
export type CallFlags = {
  /** The caller asked about price at least once (and got the approved answer). */
  pricingAsked?: boolean;
  /** The job-scope question was already asked. */
  scopeAsked?: boolean;
  /** The caller asked whether they are talking to an AI and was told. */
  identityAnswered?: boolean;
  /** The caller picked or asked for a language; keypad/speech no longer re-decide it. */
  languageLocked?: boolean;
  /** The service the caller wanted is not offered by this business. */
  serviceNotOffered?: boolean;
  /** The recap was read back once. */
  recapped?: boolean;
  /** "For English, press 1" was repeated after a French turn the recognizer could not follow. */
  englishHinted?: boolean;
  /**
   * The call opened like the LiveKit agent, with no keypad menu: the language
   * the caller is heard speaking (streaming voice) decides the language.
   */
  autoLanguage?: boolean;
  /** How many times the caller was politely steered back from an unrelated question. */
  offTopic?: number;
  /** How many times the name was asked again because the answer was not a name. */
  nameRetries?: number;
};

/** Caller details a voice agent read back and the caller agreed to. */
export type ConfirmedField = "callerName" | "callbackE164" | "serviceAddress";

/**
 * Where a call came from and how its provider last reported it. Optional on a
 * session: records saved before call activity was tracked have none, and read
 * exactly as they always did.
 */
export type CallActivity = {
  provider: "twilio" | "bland" | "livekit";
  direction: "inbound";
  /**
   * What first created this record. `missed_call` is a missed-call text-back
   * (Module A) call, read into the list at display time; it is never stored as
   * a receptionist session.
   */
  origin:
    | "incoming"
    | "status_callback"
    | "declined"
    | "agent_report"
    | "missed_call";
  /** Module A's own verdict on the call (`missed_call` records only). */
  disposition?: "missed" | "answered" | "abandoned" | "after_hours_missed";
  /** The provider's terminal call status: completed, no-answer, busy, failed, canceled. */
  providerStatus?: string;
  /** Why the receptionist did not take the call (deactivated, outside its hours, routing). */
  declinedCode?: string;
  /** `startedAt` is the end time minus the reported duration, not a provider timestamp. */
  startDerived?: true;
  /** What is stored so far came from the agent during the call; its final report never arrived. */
  draft?: true;
};

export type CallFollowUp = {
  status: "pending" | "done" | "failed";
  /** Times it was started. */
  attempts: number;
  /** Nobody else may start it before this: a lease while it runs, a pause after a failure. */
  nextAttemptAt?: string;
  /** The summary is built and saved; a repeat reuses it. */
  preparedAt?: string;
  /** The owner's messages were sent (or recorded as failed, for the retry job). */
  deliveredAt?: string;
  /** The side effects ran at least once: anything not repeat-safe is skipped after that. */
  hooksStartedAt?: string;
};

export type CallSession = {
  id: string;
  /**
   * Provider call id with a channel prefix: `lk_` (LiveKit agent) or `bl_`
   * (Bland agent). Twilio webhook calls use the Twilio CallSid.
   */
  callSid: string;
  configId: string;
  clientAccountId: string;
  fromE164: string;
  toE164: string;
  language: ReceptionistLanguage;
  status: CallStatus;
  step: CallStep;
  intent?: CallIntent;
  outcome?: CallOutcome;
  afterHours: boolean;
  slots: CallSlots;
  /**
   * Slots that were confirmed with the caller (voice agent `save_details`, or
   * used by a real booking). A later, unconfirmed repeat of the same field
   * from the agent never replaces them.
   */
  confirmedFields?: ConfirmedField[];
  booking?: CallBooking;
  urgency?: UrgencyClassification;
  turns: CallTurn[];
  silenceCount: number;
  callerTurnCount: number;
  /** Consecutive turns the recognizer was unsure about (reset by a clear one). */
  unclearCount?: number;
  /** Conversation bookkeeping that keeps the receptionist from repeating itself. */
  flags?: CallFlags;
  transfers: TransferAttempt[];
  callbackRequest?: CallbackRequest;
  /** How this call was routed (ring-first, hand-off, personal-contact policy). */
  routing?: CallRouting;
  /** Provider, direction and the provider's last reported status. */
  activity?: CallActivity;
  recordingUrl?: string;
  /** The owner was told about a voicemail that arrived after the call was closed. */
  voicemailAlertedAt?: string;
  summary?: CallSummary;
  context?: CallContext;
  notifications: NotificationDelivery[];
  notificationRetry?: NotificationRetryState;
  finalizedAt?: string;
  /**
   * What the owner is owed after the call (summary, alerts, CRM lead). Saved
   * with `finalizedAt`, so a server that stops halfway leaves work that the
   * scheduled tick finishes instead of a call nobody hears about. Absent on
   * calls that need none and on records older than this field.
   */
  followUp?: CallFollowUp;
  /** Set once Module A SMS recovery was handed this call. */
  smsRecoveryTriggeredAt?: string;
  transcriptPurgedAt?: string;
  durationSeconds?: number;
  startedAt: string;
  endedAt?: string;
  updatedAt: string;
  /** Optimistic concurrency token — stores increment on each save. */
  version: number;
};

/* ------------------------------------------------------------------------- */
/* Provider-neutral voice verbs (Fonoster-style)                              */
/* ------------------------------------------------------------------------- */

/** Logical callback targets; renderers map them to URLs or in-process hooks. */
export type VoiceCallbackStep =
  | "gather"
  | "dial"
  | "voicemail"
  /** TwiML run on the contractor's leg when they answer (press-1 screening). */
  | "screen"
  | "screen_result";

export type VoiceVerb =
  | {
      verb: "say";
      text: string;
      language: ReceptionistLanguage;
      voice: string;
      /** Owner-chosen pace; the TwiML renderer turns it into SSML. */
      speed?: SpeakingSpeed;
    }
  | {
      verb: "gather";
      next: "gather" | "screen_result";
      language: ReceptionistLanguage;
      /** Prompts spoken while listening (barge-in allowed), in order. */
      prompts: {
        text: string;
        voice: string;
        language: ReceptionistLanguage;
        speed?: SpeakingSpeed;
      }[];
      input: ("speech" | "dtmf")[];
      timeoutSeconds: number;
      numDigits?: number;
      hints?: string[];
    }
  | {
      verb: "dial";
      next: "dial";
      phoneE164: string;
      callerIdE164?: string;
      timeoutSeconds: number;
      /** Run press-1 screening on the answered leg before bridging. */
      screen?: boolean;
    }
  | {
      /**
       * Hand the call to the LiveKit voice agent over SIP. The renderer
       * resolves the SIP host and credentials from the environment, so no
       * secret ever sits in a plan.
       */
      verb: "sip_handoff";
      next: "dial";
      target: "livekit";
      /** The business number the caller dialed (the agent looks it up). */
      calledE164: string;
      timeoutSeconds: number;
    }
  | {
      verb: "record";
      next: "voicemail";
      maxLengthSeconds: number;
    }
  | { verb: "pause"; seconds: number }
  | { verb: "hangup" };

export type VoicePlan = {
  sessionId: string | null;
  verbs: VoiceVerb[];
};

/* ------------------------------------------------------------------------- */
/* Brain (decision policy)                                                    */
/* ------------------------------------------------------------------------- */

export type AgentAction =
  | { type: "ask" }
  | { type: "transfer"; targetId: string }
  | { type: "end_call" };

export type AgentDecision = {
  reply: string;
  action: AgentAction;
  nextStep: CallStep;
  slots?: Partial<CallSlots>;
  intent?: CallIntent;
  outcome?: CallOutcome;
  brain: "rules" | "llm" | "guardrail";
  /** Bookkeeping the brain changed on this turn (merged into session.flags). */
  flags?: Partial<CallFlags>;
};

export type BrainInput = {
  config: ReceptionistConfig;
  session: CallSession;
  utterance: string;
  digits?: string;
};

export type ReceptionistBrain = {
  decide(input: BrainInput): Promise<AgentDecision>;
};
