/**
 * AI Receptionist engine — transport-neutral call orchestration.
 *
 * Flow: answer → (language menu) → greeting → listen → [emergency guardrail]
 *       → brain decides (ask / transfer / end) → … → call ends → summary →
 *       notifications (+ Module A SMS recovery when the caller hung up early).
 *
 * Every public method returns a `VoicePlan`; webhooks render it to TwiML and a
 * self-hosted voice server can execute it directly (see voice.ts).
 */

import { randomUUID } from "@/lib/id";
import { normalizeProviderNumber } from "@/lib/phone";
import { logReceptionistDiagnostic } from "./diagnostics";
import { isAfterHours } from "@/product/missed-call/call-handling";
import { lineIsOn } from "./call-handling";
import { resolveInboundRouting } from "@/product/telephony/call-routing";
import {
  LIVEKIT_MIN_ANSWERED_SECONDS,
  livekitHandoffReady,
  livekitRetryAfterSeconds,
} from "@/product/telephony/livekit-handoff";
import {
  relayAnswers,
  relayDetectsLanguage,
  type RelayLeg,
} from "@/product/telephony/relay-mode";
import { screeningPrompt } from "@/product/telephony/caller-policy";
import { classifyUrgency } from "@/product/missed-call/urgency";
import type { Clock } from "@/product/missed-call/types";
import {
  nextMissingStep,
  questionForStep,
  wrapUpOutcome,
  wrapUpReply,
} from "./brain-rules";
import {
  cleanDuration,
  bareSession,
  mergeFlags,
  mergeUrgency,
  emergencyTransferAllowed,
} from "./call-session";
import {
  voiceOf,
  listen,
  say,
  openingFor,
  afterHoursNotice,
  appendEnglishHint,
  hangupPlan,
  sipHandoffPlan,
  policyMessagePlan,
} from "./voice-plans";
import {
  localDayWindow,
  matchOffered,
  parseTimePreference,
  pickOffers,
  readOptions,
  spokenSlotLabel,
  toOfferedSlots,
  type OpeningsResult,
  type ReceptionistScheduler,
  type ReserveResult,
} from "./booking";
import {
  detectLanguageSwitch,
  isGreetingOnly,
  languageForDigits,
  looksEnglish,
} from "./language-select";
import type { LlmClient } from "./llm";
import { DEFAULT_VOICES } from "./config";
import type { ReceptionistNotifier } from "./notifications";
import {
  greetingStatement,
  languageMenuPrompts,
  openingQuestion,
  phrase,
} from "./prompts";
import { isConflictError, type ReceptionistStore } from "./store";
import { isPracticeCall } from "./call-history";
import { buildCallSummary, generateAiSummary } from "./summary";
import type {
  AgentDecision,
  CallBooking,
  CallContext,
  CallSession,
  CallSlots,
  CallStep,
  CallSummary,
  CallTurn,
  ReceptionistBrain,
  ReceptionistConfig,
  ReceptionistLanguage,
  TransferAttempt,
  VoicePlan,
  VoiceVerb,
} from "./types";
import { transferRingTimeoutSeconds } from "./transfer-policy";

export type ReceptionistEngineDeps = {
  store: ReceptionistStore;
  /** Current receptionist profiles (env-loaded registry). */
  configs: () => ReceptionistConfig[];
  brain: ReceptionistBrain;
  notifier: ReceptionistNotifier;
  llm?: LlmClient | null;
  clock?: Clock;
  /** Hand an incomplete call to Module A SMS recovery. */
  onIncompleteCall?: (input: {
    clientAccountId: string;
    callerE164: string;
    callSid: string;
    at: Date;
  }) => Promise<void>;
  /**
   * Look up what is already known about the caller (website lead, earlier
   * calls). Runs at finalization only — never on the live call path.
   */
  lookupContext?: (input: {
    clientAccountId: string;
    callerE164: string;
    callbackE164?: string;
    excludeSessionId: string;
  }) => Promise<CallContext | null>;
  /** Side effects after a call is finalized (timeline, CRM…). */
  /**
   * Throwing means "run me again later": the follow-up stays pending. A repeat
   * has `firstRun: false`, for the effects that must happen once.
   */
  onFinalized?: (
    session: CallSession,
    config: ReceptionistConfig,
    run: { firstRun: boolean },
  ) => Promise<void>;
  /** Scheduling is used only after the owner's phone-booking opt-in. */
  scheduler?: ReceptionistScheduler;
  /**
   * Which business a number belongs to when no loaded profile answers it (not
   * loaded on this server, or switched off), read straight from the database.
   * Asked only for calls that would otherwise belong to nobody.
   */
  lookupUnloadedLine?: (toE164: string) => Promise<UnloadedLine>;
  /** Report an outage without delaying the live call. Delivery owns its lifetime. */
  onFailure?: (failure: ReceptionistFailure) => void;
  /**
   * Whether the LiveKit SIP hand-off is configured. Defaults to the
   * environment check; tests inject it.
   */
  livekitHandoffReady?: () => boolean;
  /**
   * Whether this leg is answered by the streaming voice in language-detection
   * mode, so the opening is the LiveKit agent's (no keypad menu). Defaults to
   * the environment (relay-mode.ts); tests inject it.
   */
  hearsCallerLanguage?: (config: ReceptionistConfig, leg: RelayLeg) => boolean;
  /** Seconds a failed agent is skipped for (env default 300; tests inject it). */
  livekitRetryAfterSeconds?: () => number;
  /**
   * Authoritative, uncached "is this line still switched on?" for a tenant
   * profile, asked once when a call starts. `configs()` can be up to ~30 s
   * old on a server instance, so a business that just turned its receptionist
   * off must not have it answer one more call from that stale copy.
   */
  confirmActive?: (config: ReceptionistConfig) => Promise<boolean>;
};

export type UnloadedLine =
  | {
      kind: "found";
      /** Good enough to take a message and tell the owner; never used to converse. */
      config: ReceptionistConfig;
      /** The owner switched the receptionist off, as opposed to "not loaded here". */
      off: boolean;
    }
  /** The number's organization is suspended or closed. */
  | { kind: "inactive" }
  /** No business has this number. */
  | { kind: "unknown" };

export type ReceptionistFailure = {
  clientAccountId?: string;
  /** When the business is known by its organization rather than its client account. */
  organizationId?: string;
  operation: string;
  errorCode: string;
};

/** How long one server may work on a call's follow-up before another may take over. */
const FOLLOW_UP_LEASE_MS = 5 * 60_000;
/** Pause after each failed attempt; one attempt per entry, then an incident. */
const FOLLOW_UP_BACKOFF_MS = [1, 5, 15, 60, 240, 720].map((m) => m * 60_000);
/** A pending follow-up older than this is left alone: the news is no longer news. */
const FOLLOW_UP_WINDOW_MS = 72 * 3_600_000;

function followUpDue(session: CallSession, now: Date): boolean {
  const work = session.followUp;
  return (
    work?.status === "pending" &&
    (!work.nextAttemptAt || Date.parse(work.nextAttemptAt) <= now.getTime())
  );
}

/**
 * How a call that never got its end ended. The voice agent saves what it learns
 * during the call, so a call whose final report never came can still hold a
 * booking or a request, and must not read as a hang-up.
 */
function abandonedOutcome(session: CallSession): NonNullable<CallSession["outcome"]> {
  if (session.activity?.origin !== "agent_report") return "caller_hung_up";
  if (session.booking?.status === "booked") return "appointment_booked";
  return session.slots.issue || session.slots.message || session.callbackRequest
    ? "message_taken"
    : "caller_hung_up";
}

/** The caller is on the line while a number is looked up. */
const LINE_LOOKUP_TIMEOUT_MS = 2500;

/** Twilio allows ~15 s per webhook; a slow calendar must not eat all of it. */
const SCHEDULER_TIMEOUT_MS = 7000;
/** Lists of times read out per call before falling back to a request. */
const MAX_OFFER_ROUNDS = 2;
/** Answers that matched no offered time before falling back to a request. */
const MAX_OFFER_MISSES = 2;
/** Quiet turns in a row before the call ends politely ("still there?" comes first). */
const MAX_SILENT_TURNS = 2;
/** Times in a row the recognizer may be asked to repeat before the engine goes on with what it has. */
const MAX_UNCLEAR_TURNS = 2;

/**
 * Below this recognizer confidence a free-form answer is asked again rather than
 * trusted. 0 turns the check off. Twilio reports 0–1 for speech; clear speech is
 * usually above 0.8.
 */
export function minAsrConfidence(env: Record<string, string | undefined> = process.env): number {
  const raw = env.RECEPTIONIST_MIN_ASR_CONFIDENCE;
  if (raw === undefined || raw.trim() === "") return 0.5;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 0.9 ? value : 0.5;
}

/** Steps whose answer is a free-form sentence the recognizer can get wrong. */
const CLARIFY_STEPS = new Set<CallStep>([
  "reason",
  "scope",
  "name",
  "address",
  "callback_number",
  "preferred_time",
  "correction",
]);

const TERMINAL_CALL_STATUSES = new Set([
  "completed",
  "busy",
  "failed",
  "no-answer",
  "canceled",
  "cancelled",
]);

/** Provider statuses that mean nobody took the call. */
const UNANSWERED_STATUSES = new Set([
  "busy",
  "failed",
  "no-answer",
  "canceled",
  "cancelled",
]);

/** Steps where free-form speech is screened for emergencies. */
const EMERGENCY_SCREEN_STEPS = new Set([
  "language",
  "reason",
  "scope",
  "correction",
  "offer_slot",
  "anything_else",
]);

/** Schedules work after the response (Next `after`, Workers `waitUntil`). */
export type DeferFn = (task: () => Promise<void>) => void;

/** Drop unset keys so stored sessions stay small and comparable. */
function compactRouting(
  routing: NonNullable<CallSession["routing"]>,
): CallSession["routing"] {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(routing)) if (v !== undefined) out[k] = v;
  return Object.keys(out).length > 0
    ? (out as NonNullable<CallSession["routing"]>)
    : undefined;
}

/** Record a failed phone booking for the reliability dashboard; never throws. */
function reportBookingFailure(errorCode: string) {
  void import("@/product/reliability/hooks")
    .then(({ recordFailure }) =>
      recordFailure({
        service: "ai_receptionist",
        operation: "book_appointment",
        errorCode,
        severity: "medium",
        retryable: true,
      }),
    )
    .catch(() => undefined);
}

/** A scheduling call that answers inside the webhook budget, or null. */
async function withinBudget<T>(task: () => Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), SCHEDULER_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    console.error("[receptionist] scheduling call failed", err);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export type ReceptionistEngine = ReturnType<typeof createReceptionistEngine>;

export function createReceptionistEngine(deps: ReceptionistEngineDeps) {
  const clock = deps.clock ?? { now: () => new Date() };
  const nowIso = () => clock.now().toISOString();

  function resolveConfig(toE164: string): ReceptionistConfig | null {
    const enabled = deps.configs().filter((c) => c.enabled);
    const digits = (s: string) =>
      s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    const byNumber = enabled.find(
      (c) => digits(c.phoneNumberE164) === digits(toE164),
    );
    if (byNumber) return byNumber;
    // Forwarded numbers arrive with a different To; a single founder-managed
    // profile still answers. Never fall back to a tenant profile: an unknown
    // number must not be answered as some other business.
    return enabled.length === 1 && enabled[0]!.source !== "profile"
      ? enabled[0]!
      : null;
  }

  function configFor(session: CallSession): ReceptionistConfig | null {
    return deps.configs().find((c) => c.id === session.configId) ?? null;
  }

  /** Whose number this is, or null when it cannot be told right now. */
  async function lookupLine(toE164: string): Promise<UnloadedLine | null> {
    if (!deps.lookupUnloadedLine || !toE164) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        deps.lookupUnloadedLine(toE164),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), LINE_LOOKUP_TIMEOUT_MS);
        }),
      ]);
    } catch (err) {
      logReceptionistDiagnostic({
        event: "incoming_declined",
        code: "LINE_LOOKUP_FAILED",
        dialedNumber: toE164,
        error: err,
      });
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** The call's own config, also when its line is not loaded here or was switched off since. */
  async function configForStored(
    session: CallSession,
  ): Promise<ReceptionistConfig | null> {
    const loaded = configFor(session);
    if (loaded) return loaded;
    const line = await lookupLine(session.toE164);
    return line?.kind === "found" && line.config.id === session.configId
      ? line.config
      : null;
  }

  /** Something of ours to repair; the business's receptionist is not reported offline. */
  function reportPlatformFailure(operation: string, errorCode: string) {
    try {
      deps.onFailure?.({ operation, errorCode });
    } catch (err) {
      console.warn("[receptionist] failure report skipped", err);
    }
  }

  /** Send the owner an alert and note the deliveries on the call, where the retry job finds a failed one. */
  async function deliverAndRecord(
    config: ReceptionistConfig,
    session: CallSession,
    summary: CallSummary,
  ): Promise<void> {
    const deliveries = await deps.notifier.deliverSummary(config, session, summary);
    if (deliveries.length === 0) return;
    await update(session.id, (latest) => ({
      ...latest,
      notifications: [...latest.notifications, ...deliveries],
    }));
  }

  /**
   * A voicemail on a call the owner has not been told about yet (a line that is off
   * or not loaded): tell them there is a message to listen to. One call, one alert:
   * a call that was already announced keeps the recording on its record and nothing
   * more is sent. Never throws.
   */
  async function alertOwnerOfVoicemail(sessionId: string): Promise<void> {
    let callSid: string | undefined;
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const stored = await deps.store.getSession(sessionId);
        if (!stored) return;
        callSid = stored.callSid;
        if (
          !stored.recordingUrl ||
          !stored.finalizedAt ||
          stored.voicemailAlertedAt ||
          // Already announced, or its follow-up is about to do it.
          stored.summary ||
          stored.followUp ||
          isPracticeCall(stored)
        )
          return;
        const config = await configForStored(stored);
        if (!config) {
          reportPlatformFailure("voicemail", "VOICEMAIL_NOT_DELIVERED");
          return;
        }
        const summary = buildCallSummary(config, stored);
        let claimed: CallSession;
        try {
          claimed = await save({ ...stored, summary, voicemailAlertedAt: nowIso() });
        } catch (err) {
          if (!isConflictError(err)) throw err;
          continue;
        }
        await deliverAndRecord(config, claimed, summary);
        return;
      }
    } catch (err) {
      logReceptionistDiagnostic({
        event: "call_record_failed",
        code: "VOICEMAIL_ALERT_FAILED",
        callSid,
        error: err,
      });
      reportPlatformFailure("voicemail", "VOICEMAIL_NOT_DELIVERED");
    }
  }

  /** A call with a recording and nothing more certain on record was a voicemail. */
  function voicemailOutcome(session: CallSession): CallSession["outcome"] {
    return !session.outcome ||
      session.outcome === "caller_hung_up" ||
      session.outcome === "failed"
      ? "voicemail"
      : session.outcome;
  }

  /**
   * A call the receptionist did not take (switched off, outside its hours,
   * rejected by routing) still happened and is the owner's to see. Saved as a
   * finished record. Best effort: the caller's answer never waits on a retry
   * or fails because of it, and Twilio retrying the call changes nothing
   * (one record per call id).
   */
  async function recordDeclined(
    config: ReceptionistConfig,
    input: { callSid: string; fromE164: string; toE164: string },
    declinedCode: string,
    defer?: DeferFn,
  ): Promise<void> {
    try {
      const at = clock.now();
      const { session, created } = await deps.store.insertSessionIfAbsent(
        bareSession(config, input, at, {
          status: "completed",
          step: "done",
          outcome: "caller_hung_up",
          endedAt: at.toISOString(),
          finalizedAt: at.toISOString(),
          activity: {
            provider: "twilio",
            direction: "inbound",
            origin: "declined",
            declinedCode,
          },
        }),
      );
      // Only the request that saved the record alerts: Twilio retrying the call
      // finds it already there. The alert is sent after the caller's answer.
      // One call, one alert: a caller invited to leave a message is announced
      // when the message arrives, or when the call ends without one.
      if (created && config.callRecordingEnabled === false) {
        const alert = () => alertOwnerOfUnhandledCall(session.id);
        if (defer) defer(alert);
        else await alert();
      }
    } catch (err) {
      logReceptionistDiagnostic({
        event: "call_record_failed",
        code: declinedCode,
        callSid: input.callSid,
        error: err,
      });
    }
  }

  /**
   * A call the receptionist never handled (declined by its own rules, or known
   * only from the provider's status callback) is still the owner's to follow
   * up, so the owner is told. The caller is not: no text-back, no CRM lead.
   *
   * The call is claimed by saving its summary first, so a repeated webhook or a
   * second worker cannot send a second alert; the deliveries are then recorded
   * on the call, where the notification retry job finds a failed one. Never
   * throws: a failed alert is logged and must not fail the webhook.
   */
  async function alertOwnerOfUnhandledCall(sessionId: string): Promise<void> {
    let callSid: string | undefined;
    try {
      let claimed: CallSession | null = null;
      let summary: CallSummary | null = null;
      let config: ReceptionistConfig | null = null;
      for (let attempt = 0; attempt < 3 && !claimed; attempt += 1) {
        const stored = await deps.store.getSession(sessionId);
        if (!stored) return;
        callSid = stored.callSid;
        const origin = stored.activity?.origin;
        if (
          stored.summary ||
          isPracticeCall(stored) ||
          (origin !== "declined" && origin !== "status_callback")
        )
          return;
        // A call that connected to someone (a "completed" status with no
        // receptionist record) is not known to be missed: it is listed, not alerted.
        const provider = (stored.activity?.providerStatus ?? "").toLowerCase();
        if (origin === "status_callback" && !UNANSWERED_STATUSES.has(provider))
          return;
        config = await configForStored(stored);
        if (!config) return;
        summary = buildCallSummary(config, stored);
        try {
          claimed = await save({ ...stored, summary });
        } catch (err) {
          // Someone else wrote to the call meanwhile: read it again.
          if (!isConflictError(err)) throw err;
        }
      }
      if (!claimed || !summary || !config) return;

      await deliverAndRecord(config, claimed, summary);
    } catch (err) {
      logReceptionistDiagnostic({
        event: "call_record_failed",
        code: "OWNER_ALERT_FAILED",
        callSid,
        error: err,
      });
    }
  }

  /** Ask a question (one or two short prompts) and record what was said. */
  function askPlan(
    config: ReceptionistConfig,
    session: CallSession,
    prompts: { text: string; lang?: ReceptionistLanguage }[],
  ): { session: CallSession; plan: VoicePlan } {
    const spoken = prompts.filter((p) => p.text.trim());
    const next: CallSession = {
      ...session,
      turns: [
        ...session.turns,
        ...spoken.map((p) =>
          turn("agent", p.text, { action: "ask", brain: "rules" }),
        ),
      ],
    };
    return {
      session: next,
      plan: { sessionId: next.id, verbs: [listen(config, next, spoken)] },
    };
  }

  /**
   * The language menu is over: the call goes on in `language` and the caller is
   * asked what they need. The greeting is not repeated. `chosen` is true when the
   * caller pressed a key or asked for the language, so it is acknowledged.
   */
  function continueInLanguage(
    config: ReceptionistConfig,
    session: CallSession,
    language: ReceptionistLanguage,
    opts: { chosen: boolean },
  ): { session: CallSession; plan: VoicePlan } {
    const next: CallSession = {
      ...session,
      language,
      step: "reason",
      silenceCount: 0,
      unclearCount: 0,
      flags: { ...session.flags, languageLocked: true },
    };
    const prompts: { text: string }[] = [];
    if (opts.chosen) {
      prompts.push({
        text: phrase(
          language === "en" ? "languageChosenEn" : "languageChosenFr",
          language,
        ),
      });
    }
    const notice = afterHoursNotice(config, next);
    if (notice) prompts.push({ text: notice });
    prompts.push({ text: openingQuestion(config, language) });
    return askPlan(config, next, prompts);
  }

  /**
   * The recognizer was unsure of a French turn. Ask again, and remind an
   * English speaker that a key is waiting for them.
   */
  function askAgainWithEnglishHint(
    config: ReceptionistConfig,
    session: CallSession,
  ): { session: CallSession; plan: VoicePlan } {
    const next: CallSession = {
      ...session,
      unclearCount: (session.unclearCount ?? 0) + 1,
      flags: { ...session.flags, englishHinted: true },
    };
    return askPlan(config, next, [
      { text: phrase("unclear", "fr"), lang: "fr" },
      { text: phrase("pressForEnglish", "en"), lang: "en" },
    ]);
  }

  /** The caller asked, out loud, to continue in another language. */
  function switchLanguageMidCall(
    config: ReceptionistConfig,
    session: CallSession,
    language: ReceptionistLanguage,
  ): { session: CallSession; plan: VoicePlan } {
    let booking = session.booking;
    let question: string;
    if (session.step === "offer_slot" && booking) {
      // The times are re-worded in the new language; the times themselves do not change.
      booking = {
        ...booking,
        offered: booking.offered.map((slot) => ({
          ...slot,
          label: spokenSlotLabel(slot.startAt, booking!.timezone, language),
        })),
      };
      question = phrase("offerSlots", language, {
        options: readOptions(booking.offered),
      });
    } else {
      const step: CallStep =
        session.step === "language" || session.step === "done"
          ? "reason"
          : session.step;
      question = questionForStep(step, language, session, session.slots);
    }
    const next: CallSession = {
      ...session,
      language,
      booking,
      silenceCount: 0,
      unclearCount: 0,
      flags: { ...session.flags, languageLocked: true },
    };
    return askPlan(config, next, [
      {
        text: phrase(
          language === "en" ? "languageSwitchedEn" : "languageSwitchedFr",
          language,
        ),
      },
      { text: question },
    ]);
  }

  function turn(
    speaker: CallTurn["speaker"],
    text: string,
    extra: Partial<CallTurn> = {},
  ): CallTurn {
    return { at: nowIso(), speaker, text, ...extra };
  }

  async function save(session: CallSession): Promise<CallSession> {
    return deps.store.saveSession({ ...session, updatedAt: nowIso() });
  }

  /**
   * Re-run a mutation once on an optimistic-lock conflict.
   *
   * `expectedCallSid`, when given, must match the session's own CallSid.
   * sessionId alone is an unguessable UUID, but this closes the gap where a
   * stale/replayed Twilio callback (or a bug on Twilio's side re-sending an
   * action URL for an ended leg) could otherwise touch a session that has
   * since moved on to a different call.
   */
  async function withSession<T>(
    sessionId: string,
    fn: (
      session: CallSession,
    ) => Promise<{ session: CallSession | null; result: T }>,
    expectedCallSid?: string,
  ): Promise<T | null> {
    const attempts = 4;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const session = await deps.store.getSession(sessionId);
      if (!session) return null;
      if (expectedCallSid && session.callSid !== expectedCallSid) {
        logReceptionistDiagnostic({
          event: "webhook_failed",
          code: "SESSION_CALL_SID_MISMATCH",
          callSid: expectedCallSid,
        });
        return null;
      }
      const { session: next, result } = await fn(session);
      if (!next) return result;
      try {
        await save(next);
        return result;
      } catch (err) {
        if (!isConflictError(err) || attempt === attempts - 1) throw err;
      }
    }
    return null;
  }

  /** The LiveKit agent answers this call's AI leg (falls back when unset). */
  function usesLivekit(config: ReceptionistConfig): boolean {
    if (config.voiceEngine !== "livekit") return false;
    return (deps.livekitHandoffReady ?? livekitHandoffReady)();
  }

  /**
   * The agent failed this business's latest call that reached it, less than
   * the retry window ago: don't make this caller ring through the whole
   * answer timeout too. Only real failures count; a caller who hung up, or a
   * call that skipped the agent, does not extend the window. Any doubt (the
   * lookup fails or is slow) means "try the agent", as before.
   */
  async function agentRecentlyFailed(
    config: ReceptionistConfig,
    at: Date,
  ): Promise<boolean> {
    const windowSeconds = (deps.livekitRetryAfterSeconds ?? livekitRetryAfterSeconds)();
    if (windowSeconds <= 0) return false;
    const since = at.getTime() - windowSeconds * 1000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const recent = await Promise.race([
        deps.store.listSessions({ clientAccountId: config.clientAccountId, limit: 10 }),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), 800);
        }),
      ]);
      if (!recent) return false;
      for (const s of recent) {
        if (s.configId !== config.id) continue;
        if (Date.parse(s.startedAt) < since) break;
        const handoff = s.routing?.handoff;
        if (!handoff) continue;
        if (handoff.status === "connected") return false;
        if (
          handoff.status === "failed" &&
          (handoff.failure === "no_answer" || handoff.failure === "dropped")
        ) {
          return Date.parse(handoff.at) >= since;
        }
      }
      return false;
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** The streaming voice answers this leg and listens for the caller's language. */
  function hearsCallerLanguage(config: ReceptionistConfig, leg: RelayLeg): boolean {
    if (deps.hearsCallerLanguage) return deps.hearsCallerLanguage(config, leg);
    return relayAnswers(config, leg) && relayDetectsLanguage();
  }

  /**
   * The AI answers after a missed ring or a failed hand-off: the LiveKit
   * agent when it is configured, else the built-in receptionist.
   */
  function aiTakesOver(
    config: ReceptionistConfig,
    session: CallSession,
    systemNote: string,
    extra: Partial<CallSession>,
  ): { session: CallSession; result: VoicePlan } {
    const routing = { ...session.routing, ...extra.routing };
    if (usesLivekit(config) && routing.handoff?.status !== "failed") {
      const next: CallSession = {
        ...session,
        ...extra,
        status: "in_progress",
        routing: {
          ...routing,
          handoff: { target: "livekit", status: "dialing", at: nowIso() },
        },
        turns: [
          ...session.turns,
          turn("system", systemNote, { action: "missed" }),
        ],
      };
      return { session: next, result: sipHandoffPlan(config, next) };
    }
    // A LiveKit business whose agent did not pick up gets the backup voice.
    const leg: RelayLeg =
      routing.handoff?.status === "failed" ? "backup" : "first";
    const opening = openingFor(config, session.afterHours, {
      spokenLanguage: hearsCallerLanguage(config, leg),
    });
    const next: CallSession = {
      ...session,
      ...extra,
      routing,
      status: "in_progress",
      language: opening.language,
      step: opening.step,
      flags: opening.autoLanguage
        ? { ...session.flags, ...extra.flags, autoLanguage: true }
        : (extra.flags ?? session.flags),
      turns: [
        ...session.turns,
        turn("system", systemNote, { action: "missed" }),
        ...opening.prompts.map((p) =>
          turn("agent", p.text, { action: "greet", brain: "rules" }),
        ),
      ],
    };
    return {
      session: next,
      result: {
        sessionId: next.id,
        verbs: [listen(config, next, opening.prompts)],
      },
    };
  }

  /**
   * Safe plan when anything throws: apologize, then a human (fallback line)
   * or voicemail. Never dead air.
   *
   * `cause: "declined"` is for calls we chose not to answer (unknown number,
   * outside the configured handling mode): same apology, but nothing broke, so
   * nothing is reported. Anything else is a receptionist failure and is
   * reported for monitoring and owner alerts.
   *
   * `cause: "deactivated"` is a line its owner switched off. Nothing broke and
   * nothing is reported, and "technical issue" would tell the caller something
   * untrue, so it goes straight to the existing voicemail handling.
   */
  /** The business texts callers whose call ended without details, and a sender is wired. */
  function textBackAvailable(config: ReceptionistConfig): boolean {
    return config.smsRecoveryOnIncomplete && Boolean(deps.onIncompleteCall);
  }

  /**
   * True when failSafePlan(config) ends the call by promising a text: recording
   * is off, there is no fallback line to ring, and the business texts callers.
   * The caller route then has to call sendFailSafeTextBack.
   */
  function failSafePromisesText(config: ReceptionistConfig | null): boolean {
    return Boolean(
      config &&
        !config.fallbackTransferE164 &&
        config.callRecordingEnabled === false &&
        textBackAvailable(config),
    );
  }

  /**
   * Sends the missed-call text now, so a caller told "we're sending you a text"
   * gets it in seconds. The text-back dedupes on the call id, so the later
   * finalization of the same call cannot send a second one. Never throws: a
   * failed text must not turn into a failed call.
   */
  async function sendFailSafeTextBack(
    config: ReceptionistConfig,
    caller: { callerE164: string; callSid: string },
  ): Promise<boolean> {
    if (!failSafePromisesText(config) || !caller.callerE164 || !caller.callSid) {
      return false;
    }
    try {
      await deps.onIncompleteCall!({
        clientAccountId: config.clientAccountId,
        callerE164: caller.callerE164,
        callSid: caller.callSid,
        at: clock.now(),
      });
      return true;
    } catch (err) {
      console.error("[receptionist] fail-safe text-back failed", err);
      return false;
    }
  }

  function failSafePlan(
    config: ReceptionistConfig | null,
    sessionId: string | null,
    spokenLanguage?: ReceptionistLanguage,
    opts: {
      cause?: "error" | "declined" | "deactivated";
      clientAccountId?: string;
      operation?: string;
      /** False when the caller's number is unknown (blocked/anonymous): no text can be promised. */
      canText?: boolean;
      /** The business the message is for, when the call is not its receptionist's to handle. */
      messageFor?: ReceptionistConfig;
      /** Nobody would hear a message: say so instead of recording one. */
      noMessage?: boolean;
    } = {},
  ): VoicePlan {
    const speaker = config ?? opts.messageFor ?? null;
    const lang = spokenLanguage ?? speaker?.defaultLanguage ?? "fr";
    const voice =
      speaker?.voices[lang] ??
      (lang === "fr" ? "Polly.Gabrielle-Neural" : "Polly.Joanna-Neural");
    const verbs: VoiceVerb[] =
      opts.cause === "deactivated"
        ? []
        : [
            {
              verb: "say",
              text: phrase("technicalIssue", lang),
              language: lang,
              voice,
            },
          ];
    if (opts.cause !== "declined" && opts.cause !== "deactivated") {
      try {
        deps.onFailure?.({
          clientAccountId: opts.clientAccountId ?? config?.clientAccountId,
          operation: opts.operation ?? "continue_call",
          errorCode: "AI_SESSION_FAILED",
        });
      } catch (err) {
        console.warn("[receptionist] failure report skipped", err);
      }
    }
    if (opts.noMessage) {
      // Whose line this is, and so the caller's language, is not known.
      return {
        sessionId,
        verbs: [
          ...(["fr", "en"] as const).map((language) => ({
            verb: "say" as const,
            text: phrase("callBackLater", language),
            language,
            voice: DEFAULT_VOICES[language],
          })),
          { verb: "hangup" },
        ],
      };
    }
    if (config?.fallbackTransferE164) {
      verbs.push({
        verb: "dial",
        next: "dial",
        phoneE164: config.fallbackTransferE164,
        timeoutSeconds: transferRingTimeoutSeconds(config),
      });
    } else {
      verbs.push(
        ...voicemailVerbs(
          speaker,
          lang,
          Boolean(config) && opts.canText !== false,
        ),
      );
    }
    return { sessionId, verbs };
  }

  /** Take a message without the AI, or say the call was noted when recording is off. */
  function voicemailVerbs(
    config: ReceptionistConfig | null,
    lang: ReceptionistLanguage,
    canText: boolean,
  ): VoiceVerb[] {
    const voice =
      config?.voices[lang] ??
      (lang === "fr" ? "Polly.Gabrielle-Neural" : "Polly.Joanna-Neural");
    if (config?.callRecordingEnabled === false) {
      // The business switched recording off: no audio is captured, not even
      // a voicemail, and the caller is never told to call back. They are
      // promised the missed-call text only when it will really be sent
      // (sendFailSafeTextBack); otherwise they are told the team will see the
      // call. The call is logged and finalized like any other unanswered call.
      const promisesText = canText && textBackAvailable(config);
      return [
        {
          verb: "say",
          text: phrase(promisesText ? "textBackComing" : "callLogged", lang),
          language: lang,
          voice,
        },
        { verb: "hangup" },
      ];
    }
    return [
      {
        verb: "say",
        text: phrase("voicemailIntro", lang),
        language: lang,
        voice,
      },
      { verb: "record", next: "voicemail", maxLengthSeconds: 120 },
    ];
  }

  /**
   * The owner scheduled no AI for this call and nobody took it. No text is
   * promised here: finalization sends the missed-call text when it applies.
   */
  function scheduledVoicemailPlan(
    config: ReceptionistConfig,
    session: CallSession,
  ): VoicePlan {
    return {
      sessionId: session.id,
      verbs: voicemailVerbs(config, session.language, false),
    };
  }

  function startTransfer(
    session: CallSession,
    attempt: Omit<TransferAttempt, "at" | "status">,
  ): CallSession {
    return {
      ...session,
      status: "transferring",
      transfers: [
        ...session.transfers,
        { ...attempt, at: nowIso(), status: "dialing" },
      ],
    };
  }

  /** Turn a brain decision into session state + verbs. */
  function applyDecision(
    config: ReceptionistConfig,
    session: CallSession,
    decision: AgentDecision,
  ): { session: CallSession; plan: VoicePlan } {
    let next: CallSession = {
      ...session,
      slots: decision.slots
        ? { ...session.slots, ...decision.slots }
        : session.slots,
      intent: decision.intent ?? session.intent,
      outcome: decision.outcome ?? session.outcome,
      step: decision.nextStep,
      flags: mergeFlags(session, decision.flags),
      unclearCount: 0,
      turns: [
        ...session.turns,
        turn("agent", decision.reply, {
          action: decision.action.type,
          brain: decision.brain,
        }),
      ],
    };
    const lang = next.language;

    if (decision.action.type === "transfer") {
      const targetId = decision.action.targetId;
      const target =
        targetId === "fallback"
          ? config.fallbackTransferE164
            ? {
                id: "fallback",
                name: lang === "fr" ? "un membre de l'équipe" : "a team member",
                phoneE164: config.fallbackTransferE164,
              }
            : null
          : (config.routing.find((r) => r.id === targetId) ?? null);
      if (target) {
        next = startTransfer(next, {
          targetId: target.id,
          targetName: target.name,
          phoneE164: target.phoneE164,
          reason: targetId === "fallback" ? "fallback" : "caller_request",
        });
        return {
          session: next,
          plan: {
            sessionId: next.id,
            verbs: [
              say(config, lang, decision.reply),
              {
                verb: "dial",
                next: "dial",
                phoneE164: target.phoneE164,
                timeoutSeconds: transferRingTimeoutSeconds(config),
              },
            ],
          },
        };
      }
      // Unknown target: keep collecting instead of dropping the caller.
      const step = nextMissingStep(config, next, next.slots);
      const question = questionForStep(step, lang, next, next.slots);
      next = { ...next, step };
      return {
        session: next,
        plan: {
          sessionId: next.id,
          verbs: [listen(config, next, [{ text: question }])],
        },
      };
    }

    if (decision.action.type === "end_call") {
      next = {
        ...next,
        step: "done",
        outcome: next.outcome ?? wrapUpOutcome(next, next.slots),
      };
      return {
        session: next,
        plan: {
          sessionId: next.id,
          verbs: [say(config, lang, decision.reply), { verb: "hangup" }],
        },
      };
    }

    return {
      session: next,
      plan: {
        sessionId: next.id,
        verbs: [listen(config, next, [{ text: decision.reply }])],
      },
    };
  }

  async function runEmergencyPath(
    config: ReceptionistConfig,
    session: CallSession,
    utterance: string,
    defer?: DeferFn,
  ): Promise<{ session: CallSession; plan: VoicePlan }> {
    const lang = session.language;
    let next: CallSession = {
      ...session,
      intent: "emergency",
      slots: { ...session.slots, issue: session.slots.issue ?? utterance },
    };

    const sendAlerts = () =>
      deps.notifier.alertEmergency(config, next, utterance);
    if (defer) {
      // Do not hold the TwiML response (Twilio 15 s budget) on SMS latency.
      const sessionId = next.id;
      defer(async () => {
        try {
          const alerts = await sendAlerts();
          await withSession(sessionId, async (s) => ({
            session: { ...s, notifications: [...s.notifications, ...alerts] },
            result: null,
          }));
        } catch (err) {
          console.error("[receptionist] emergency alert failed", err);
        }
      });
    } else {
      try {
        const alerts = await sendAlerts();
        next = { ...next, notifications: [...next.notifications, ...alerts] };
      } catch (err) {
        console.error("[receptionist] emergency alert failed", err);
      }
    }

    if (emergencyTransferAllowed(config, next)) {
      const reply = phrase("emergencyTransfer", lang);
      next = startTransfer(
        {
          ...next,
          step: "done",
          turns: [
            ...next.turns,
            turn("agent", reply, { action: "transfer", brain: "guardrail" }),
          ],
        },
        {
          targetId: "emergency",
          targetName: lang === "fr" ? "l'équipe de garde" : "the on-call team",
          phoneE164: config.emergencyTransferE164!,
          reason: "emergency",
        },
      );
      return {
        session: next,
        plan: {
          sessionId: next.id,
          verbs: [
            say(config, lang, reply),
            {
              verb: "dial",
              next: "dial",
              phoneE164: config.emergencyTransferE164!,
              timeoutSeconds: Math.max(30, transferRingTimeoutSeconds(config)),
            },
          ],
        },
      };
    }

    const step = nextMissingStep(config, next, next.slots);
    const reply = `${phrase("emergencyNoTransfer", lang)} ${questionForStep(step, lang, next, next.slots)}`;
    next = {
      ...next,
      step,
      turns: [
        ...next.turns,
        turn("agent", reply, { action: "ask", brain: "guardrail" }),
      ],
    };
    return {
      session: next,
      plan: {
        sessionId: next.id,
        verbs: [listen(config, next, [{ text: reply }])],
      },
    };
  }

  /* ---------------------------------------------------------------------- */
  /* Phone booking                                                           */
  /*                                                                         */
  /* Deterministic on purpose: every time read out comes from the scheduling */
  /* backend, and "booked" is spoken only after it returns `confirmed`. The  */
  /* brain (rules or LLM) never reaches this stage.                          */
  /* ---------------------------------------------------------------------- */

  /**
   * The zone the business's availability is defined in. What a caller says
   * ("tomorrow morning", "Friday at 2") is read in it, because that is the
   * zone the offered times and the dashboard calendar are shown in. The
   * receptionist profile's own zone is only the fallback.
   */
  async function bookingZone(config: ReceptionistConfig): Promise<string> {
    const zone = await withinBudget(
      async () => (await deps.scheduler?.timeZone?.(config)) ?? null,
    );
    return zone ?? config.timezone;
  }

  /** Owner opted in, the caller wants an appointment and the details are in. */
  function bookingReady(
    config: ReceptionistConfig,
    session: CallSession,
    slots: CallSlots,
    intent: CallSession["intent"],
  ): boolean {
    return (
      Boolean(deps.scheduler) &&
      config.phoneBooking === true &&
      intent === "appointment" &&
      !session.booking &&
      Boolean(slots.callerName && slots.serviceAddress && slots.callbackE164)
    );
  }

  /** Back to what a call did before booking existed: a request the team confirms. */
  function fallBackToRequest(
    config: ReceptionistConfig,
    session: CallSession,
    reason: string,
    chosenLabel?: string,
  ): { session: CallSession; plan: VoicePlan } {
    const lang = session.language;
    const reply = phrase("bookingRequestOnly", lang, {
      name: session.slots.callerName,
    });
    const next: CallSession = {
      ...session,
      step: "done",
      outcome: "appointment_requested",
      booking: {
        timezone: config.timezone,
        rounds: 0,
        misses: 0,
        ...session.booking,
        status: "requested",
        offered: [],
        fallbackReason: reason,
      },
      slots: chosenLabel
        ? { ...session.slots, preferredTime: chosenLabel }
        : session.slots,
      turns: [
        ...session.turns,
        turn("agent", reply, { action: "end_call", brain: "guardrail" }),
      ],
    };
    return {
      session: next,
      plan: {
        sessionId: next.id,
        verbs: [say(config, lang, reply), { verb: "hangup" }],
      },
    };
  }

  function presentOffers(
    config: ReceptionistConfig,
    session: CallSession,
    booking: CallBooking,
    kind:
      "offerSlots" | "offerNearest" | "offerMore" | "slotTaken" | "offerRepeat",
    wish?: string,
  ): { session: CallSession; plan: VoicePlan } {
    const reply = phrase(kind, session.language, {
      options: readOptions(booking.offered),
    });
    const next: CallSession = {
      ...session,
      step: "offer_slot",
      booking,
      slots: wish
        ? { ...session.slots, preferredTime: wish.trim().slice(0, 200) }
        : session.slots,
      turns: [
        ...session.turns,
        turn("agent", reply, { action: "ask", brain: "rules" }),
      ],
    };
    return {
      session: next,
      plan: {
        sessionId: next.id,
        verbs: [listen(config, next, [{ text: reply }])],
      },
    };
  }

  async function openingsFor(
    config: ReceptionistConfig,
    session: CallSession,
    input: { serviceId?: string; from: Date; until?: Date },
  ): Promise<OpeningsResult> {
    const result = await withinBudget(() =>
      deps.scheduler!.listOpenings({
        config,
        issue: session.slots.issue,
        serviceId: input.serviceId,
        serviceAddress: session.slots.serviceAddress,
        language: session.language,
        from: input.from,
        until: input.until,
      }),
    );
    if (!result) reportBookingFailure("OPENINGS_UNAVAILABLE");
    return result ?? { ok: false, reason: "unavailable" };
  }

  /** Read out up to three real openings, ranked by what the caller asked for. */
  async function beginBooking(
    config: ReceptionistConfig,
    session: CallSession,
    wish?: string,
  ): Promise<{ session: CallSession; plan: VoicePlan }> {
    const now = clock.now();
    const zone = wish ? await bookingZone(config) : config.timezone;
    const pref = wish ? parseTimePreference(wish, now, zone) : {};
    const day = pref.dateKey ? localDayWindow(pref.dateKey, zone) : null;

    const first = await openingsFor(config, session, {
      from: day && day.from > now ? day.from : now,
      until: day?.until,
    });
    if (!first.ok) return fallBackToRequest(config, session, first.reason);

    let opened = first;
    let { picks, exact } = pickOffers(first.slots, pref, first.timezone);
    if (picks.length === 0 && day) {
      // Nothing on the day they asked for: read the next openings instead.
      const wider = await openingsFor(config, session, {
        serviceId: first.service.id,
        from: now,
      });
      if (!wider.ok) return fallBackToRequest(config, session, wider.reason);
      opened = wider;
      picks = pickOffers(wider.slots, {}, wider.timezone).picks;
      exact = false;
    }
    if (picks.length === 0) {
      return fallBackToRequest(config, session, "no_openings");
    }

    return presentOffers(
      config,
      session,
      {
        status: "offering",
        serviceId: opened.service.id,
        serviceName: opened.service.name,
        timezone: opened.timezone,
        offered: toOfferedSlots(picks, opened.timezone, session.language),
        rounds: 1,
        misses: 0,
      },
      exact ? "offerSlots" : "offerNearest",
      wish,
    );
  }

  function settleReservation(
    config: ReceptionistConfig,
    session: CallSession,
    booking: CallBooking,
    chosenLabel: string,
    reserved: ReserveResult | null,
  ): { session: CallSession; plan: VoicePlan } {
    const lang = session.language;

    if (reserved?.status === "confirmed") {
      const label = spokenSlotLabel(reserved.startAt, booking.timezone, lang);
      const reply = phrase("bookedConfirmed", lang, {
        name: session.slots.callerName,
        when: label,
      });
      const next: CallSession = {
        ...session,
        step: "done",
        outcome: "appointment_booked",
        booking: {
          ...booking,
          status: "booked",
          offered: [],
          appointmentId: reserved.appointmentId,
          startAt: reserved.startAt,
          label,
        },
        turns: [
          ...session.turns,
          turn("agent", reply, { action: "end_call", brain: "rules" }),
        ],
      };
      return {
        session: next,
        plan: {
          sessionId: next.id,
          verbs: [say(config, lang, reply), { verb: "hangup" }],
        },
      };
    }

    if (reserved?.status === "conflict" && booking.rounds <= MAX_OFFER_ROUNDS) {
      // Someone else took it while we were talking: offer what is still free.
      const { picks } = pickOffers(reserved.alternatives, {}, booking.timezone);
      if (picks.length > 0) {
        return presentOffers(
          config,
          session,
          {
            ...booking,
            offered: toOfferedSlots(picks, booking.timezone, lang),
            rounds: booking.rounds + 1,
            misses: 0,
          },
          "slotTaken",
        );
      }
    }

    const reason =
      reserved === null
        ? "reserve_timeout"
        : reserved.status === "request"
          ? reserved.reason
          : reserved.status === "conflict"
            ? "slot_taken"
            : "reserve_error";
    if (reserved === null || reserved.status === "error") {
      reportBookingFailure("RESERVE_FAILED");
    }
    return fallBackToRequest(config, session, reason, chosenLabel);
  }

  /** The caller's answer to a list of openings. */
  async function answerOffer(
    config: ReceptionistConfig,
    session: CallSession,
    utterance: string,
    digits?: string,
  ): Promise<{ session: CallSession; plan: VoicePlan }> {
    const booking = session.booking;
    if (!booking || booking.status !== "offering" || !deps.scheduler) {
      return fallBackToRequest(config, session, "booking_unavailable");
    }
    const answer = matchOffered(
      utterance,
      digits,
      booking.offered,
      booking.timezone,
    );

    if (answer.kind === "pick") {
      const chosen = booking.offered[answer.index]!;
      const reserved = await withinBudget(() =>
        deps.scheduler!.reserve({
          config,
          serviceId: booking.serviceId,
          serviceName: booking.serviceName,
          startAt: chosen.startAt,
          callerName: session.slots.callerName,
          callbackE164: session.slots.callbackE164,
          serviceAddress: session.slots.serviceAddress,
          language: session.language,
          // A repeated webhook must never book the same time twice.
          idempotencyKey: `rcs:${session.id}:${chosen.startAt}`,
        }),
      );
      return settleReservation(
        config,
        session,
        booking,
        chosen.label,
        reserved,
      );
    }

    if (answer.kind === "decline") {
      if (booking.rounds >= MAX_OFFER_ROUNDS) {
        return fallBackToRequest(config, session, "declined_openings");
      }
      const last = booking.offered.at(-1)!;
      const more = await openingsFor(config, session, {
        serviceId: booking.serviceId,
        from: new Date(Date.parse(last.startAt) + 30 * 60_000),
      });
      if (!more.ok) return fallBackToRequest(config, session, more.reason);
      const { picks } = pickOffers(more.slots, {}, more.timezone);
      if (picks.length === 0) {
        return fallBackToRequest(config, session, "no_more_openings");
      }
      return presentOffers(
        config,
        session,
        {
          ...booking,
          timezone: more.timezone,
          offered: toOfferedSlots(picks, more.timezone, session.language),
          rounds: booking.rounds + 1,
          misses: 0,
        },
        "offerMore",
      );
    }

    const misses = booking.misses + 1;
    if (misses >= MAX_OFFER_MISSES) {
      return fallBackToRequest(config, session, "unclear_answer");
    }
    return presentOffers(
      config,
      session,
      { ...booking, misses },
      "offerRepeat",
    );
  }

  /** Change the stored call, re-reading it when another request saved it first. */
  async function update(
    sessionId: string,
    change: (latest: CallSession) => CallSession,
  ): Promise<CallSession | null> {
    for (let attempt = 0; ; attempt += 1) {
      const latest = await deps.store.getSession(sessionId);
      if (!latest) return null;
      try {
        return await save(change(latest));
      } catch (err) {
        if (!isConflictError(err) || attempt >= 4) throw err;
      }
    }
  }

  /**
   * End the call and do what its owner is owed: the summary, the alerts, the CRM
   * lead. Safe to call again at any time. The first call claims the work; a
   * later one finds it done, or picks up what a stopped server left behind.
   */
  async function finalizeSession(
    sessionId: string,
  ): Promise<CallSession | null> {
    // 1) Claim the follow-up so concurrent callbacks never double-notify.
    let claimed: CallSession | null = null;
    for (let attempt = 0; attempt < 3 && !claimed; attempt += 1) {
      const current = await deps.store.getSession(sessionId);
      if (!current) return null;
      const at = clock.now();
      if (current.finalizedAt && !followUpDue(current, at)) return current;
      const attempts = current.followUp?.attempts ?? 0;
      const givingUp = attempts >= FOLLOW_UP_BACKOFF_MS.length;
      try {
        claimed = await save({
          ...current,
          status: current.status === "failed" ? "failed" : "completed",
          outcome: current.outcome ?? abandonedOutcome(current),
          // A call that stopped being reported ended about when it was last heard of.
          endedAt:
            current.endedAt ??
            (current.activity?.origin === "agent_report"
              ? current.updatedAt
              : nowIso()),
          finalizedAt: current.finalizedAt ?? nowIso(),
          // Someone else owns a quiet call's follow-up: the contractor answered
          // it, the LiveKit agent reports its own conversation, or the caller is
          // a personal contact. A summary, a missed-call text or a CRM lead sent
          // here would duplicate or invent one.
          ...(current.routing?.quiet
            ? {}
            : {
                followUp: givingUp
                  ? { ...current.followUp!, status: "failed", nextAttemptAt: undefined }
                  : {
                      ...current.followUp,
                      status: "pending",
                      attempts: attempts + 1,
                      nextAttemptAt: new Date(
                        at.getTime() + FOLLOW_UP_LEASE_MS,
                      ).toISOString(),
                    },
              }),
        });
      } catch (err) {
        if (!isConflictError(err)) throw err;
        continue;
      }
      if (givingUp && claimed.followUp) {
        logReceptionistDiagnostic({
          event: "call_record_failed",
          code: "CALL_FOLLOW_UP_FAILED",
          callSid: claimed.callSid,
        });
        // No client account: this is ours to repair, and the business must not be
        // told its receptionist is offline.
        deps.onFailure?.({
          operation: "call_follow_up",
          errorCode: "CALL_FOLLOW_UP_FAILED",
        });
        return claimed;
      }
    }
    if (!claimed) return null;
    if (claimed.routing?.quiet) return claimed;

    // 2) Do it. The call itself is saved by now, so a failure here is not the
    // caller's or the agent's to retry: the scheduled tick starts it again.
    try {
      return await followUp(claimed);
    } catch (err) {
      logReceptionistDiagnostic({
        event: "call_record_failed",
        code: "CALL_FOLLOW_UP_INTERRUPTED",
        callSid: claimed.callSid,
        error: err,
      });
      const pause =
        FOLLOW_UP_BACKOFF_MS[(claimed.followUp?.attempts ?? 1) - 1] ??
        FOLLOW_UP_LEASE_MS;
      try {
        const released = await update(sessionId, (latest) =>
          latest.followUp?.status === "pending"
            ? {
                ...latest,
                followUp: {
                  ...latest.followUp,
                  nextAttemptAt: new Date(
                    clock.now().getTime() + pause,
                  ).toISOString(),
                },
              }
            : latest,
        );
        return released ?? claimed;
      } catch {
        // The lease expires on its own.
        return claimed;
      }
    }
  }

  /** The owner's side of a finished call, saved step by step. Throws when a step must be redone. */
  async function followUp(claimed: CallSession): Promise<CallSession> {
    const config = await configForStored(claimed);
    if (!config) {
      // Not loaded on this server and not readable right now.
      throw new Error("RECEPTIONIST_CONFIG_MISSING");
    }
    // Business privacy setting: without saved transcripts, the turns go now,
    // after the summary is built from them and before anything is sent or
    // stored. The summary, caller details and outcome stay.
    const keepTranscript = config.saveCallTranscripts !== false;
    const withoutTranscript = (s: CallSession): CallSession =>
      keepTranscript || s.turns.length === 0
        ? s
        : { ...s, turns: [], transcriptPurgedAt: s.transcriptPurgedAt ?? nowIso() };
    const mark = (
      s: CallSession,
      fields: Partial<NonNullable<CallSession["followUp"]>>,
    ): CallSession["followUp"] => ({
      status: "pending",
      attempts: 1,
      ...s.followUp,
      ...fields,
    });

    let session = claimed;
    if (!session.followUp?.preparedAt || !session.summary) {
      const prepared = await prepareSummary(config, session);
      session =
        (await update(session.id, (latest) =>
          withoutTranscript({
            ...latest,
            ...prepared,
            followUp: mark(latest, { preparedAt: nowIso() }),
          }),
        )) ?? session;
    }
    const summary = session.summary;
    if (!summary) throw new Error("CALL_RECORD_GONE");

    if (!session.followUp?.deliveredAt) {
      const deliveries = await deps.notifier.deliverSummary(
        config,
        session,
        summary,
      );
      session =
        (await update(session.id, (latest) => ({
          ...latest,
          notifications: [...latest.notifications, ...deliveries],
          followUp: mark(latest, { deliveredAt: nowIso() }),
        }))) ?? session;
    }

    const firstRun = !session.followUp?.hooksStartedAt;
    if (deps.onFinalized && firstRun) {
      session =
        (await update(session.id, (latest) => ({
          ...latest,
          followUp: mark(latest, { hooksStartedAt: nowIso() }),
        }))) ?? session;
    }
    await deps.onFinalized?.(session, config, { firstRun });
    return (
      (await update(session.id, (latest) => ({
        ...latest,
        followUp: mark(latest, { status: "done", nextAttemptAt: undefined }),
      }))) ?? session
    );
  }

  /** What the summary needs that the call does not hold yet. Nothing here can fail the follow-up. */
  async function prepareSummary(
    config: ReceptionistConfig,
    session: CallSession,
  ): Promise<Pick<CallSession, "summary" | "context" | "smsRecoveryTriggeredAt">> {
    let smsRecoveryTriggeredAt = session.smsRecoveryTriggeredAt;
    const incomplete =
      session.outcome === "caller_hung_up" &&
      !session.slots.issue &&
      !session.slots.message;
    if (
      incomplete &&
      !smsRecoveryTriggeredAt &&
      config.smsRecoveryOnIncomplete &&
      deps.onIncompleteCall
    ) {
      try {
        await deps.onIncompleteCall({
          clientAccountId: config.clientAccountId,
          callerE164: session.fromE164,
          callSid: session.callSid,
          at: new Date(session.startedAt),
        });
        smsRecoveryTriggeredAt = nowIso();
      } catch (err) {
        console.error("[receptionist] SMS recovery hand-off failed", err);
      }
    }

    let context = session.context;
    if (deps.lookupContext) {
      try {
        context =
          (await Promise.race([
            deps.lookupContext({
              clientAccountId: config.clientAccountId,
              callerE164: session.fromE164,
              callbackE164: session.slots.callbackE164,
              excludeSessionId: session.id,
            }),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
          ])) ?? context;
      } catch (err) {
        console.warn("[receptionist] context lookup failed", err);
      }
    }

    const known = { ...session, context, smsRecoveryTriggeredAt };
    const summary = buildCallSummary(config, known);
    summary.aiSummary = await generateAiSummary(deps.llm ?? null, config, known);
    return {
      summary,
      ...(context ? { context } : {}),
      ...(smsRecoveryTriggeredAt ? { smsRecoveryTriggeredAt } : {}),
    };
  }

  return {
    resolveConfig,
    failSafePlan,
    failSafePromisesText,
    sendFailSafeTextBack,
    /** The scheduling backend, for callers (the voice-agent API) that book outside a Twilio call. */
    scheduler: deps.scheduler,

    /** Inbound call webhook: create the session and greet (or ring human first). */
    async startCall(input: {
      callSid: string;
      fromE164: string;
      toE164: string;
      /** Skip human-first / overflow ring and go straight to the AI. */
      skipHumanRing?: boolean;
      /** Twilio `ForwardedFrom`: the line the carrier forwarded from, if sent. */
      forwardedFromE164?: string;
      /** Runs the owner's alert for a declined call after the caller's answer. */
      defer?: DeferFn;
    }): Promise<VoicePlan> {
      const config = resolveConfig(input.toE164);
      if (!config) {
        const configs = deps.configs();
        logReceptionistDiagnostic({
          event: "incoming_declined",
          code: "NO_ENABLED_CONFIG_FOR_NUMBER",
          callSid: input.callSid,
          dialedNumber: input.toE164,
          profiles: configs.length,
          enabledProfiles: configs.filter((c) => c.enabled).length,
        });
        const line = await lookupLine(input.toE164);
        if (line?.kind === "found") {
          // The business is known, so the call is kept and the owner told, and
          // the voicemail taken now can be linked to it.
          await recordDeclined(
            line.config,
            input,
            line.off ? "RECEPTIONIST_DEACTIVATED" : "RECEPTIONIST_NOT_LOADED",
            input.defer,
          );
          return failSafePlan(null, null, undefined, {
            cause: line.off ? "deactivated" : "declined",
            messageFor: line.config,
          });
        }
        if (line) {
          if (line.kind === "unknown") {
            reportPlatformFailure("incoming_call", "UNKNOWN_DIALED_NUMBER");
          }
          return failSafePlan(null, null, undefined, {
            cause: "declined",
            noMessage: true,
          });
        }
        // Whose number it is cannot be told right now: take the message, and
        // link it to the business when the recording arrives.
        return failSafePlan(null, null, undefined, { cause: "declined" });
      }

      if (deps.confirmActive && !(await deps.confirmActive(config))) {
        logReceptionistDiagnostic({
          event: "incoming_declined",
          code: "RECEPTIONIST_DEACTIVATED",
          callSid: input.callSid,
          dialedNumber: input.toE164,
        });
        await recordDeclined(config, input, "RECEPTIONIST_DEACTIVATED", input.defer);
        return failSafePlan(null, null, undefined, {
          cause: "deactivated",
          messageFor: config,
        });
      }

      const at = clock.now();
      if (!lineIsOn(config)) {
        logReceptionistDiagnostic({
          event: "incoming_declined",
          code: "CALL_HANDLING_MODE_DECLINED",
          callSid: input.callSid,
          dialedNumber: input.toE164,
        });
        await recordDeclined(config, input, "CALL_HANDLING_MODE_DECLINED", input.defer);
        return failSafePlan(null, null, undefined, {
          cause: "declined",
          messageFor: config,
        });
      }

      // Shared with the dashboard simulation (telephony/call-routing.ts): a
      // simulated call is routed by exactly this decision.
      const { policy, routing } = resolveInboundRouting({
        config,
        fromE164: input.fromE164,
        now: at,
        skipHumanRing: input.skipHumanRing,
      });

      if (routing.action === "reject") {
        logReceptionistDiagnostic({
          event: "incoming_declined",
          code: "ROUTING_REJECTED",
          callSid: input.callSid,
          dialedNumber: input.toE164,
        });
        await recordDeclined(config, input, "ROUTING_REJECTED", input.defer);
        return failSafePlan(config, null, undefined, { cause: "declined" });
      }

      const handsOff =
        policy.kind === "ai" &&
        routing.action === "ai" &&
        usesLivekit(config);
      // During an agent outage the backup answers at once, not after the 15 s wait.
      const skipAgent = handsOff && (await agentRecentlyFailed(config, at));
      if (skipAgent) {
        logReceptionistDiagnostic({
          event: "livekit_skipped",
          code: "LIVEKIT_RECENTLY_FAILED",
          callSid: input.callSid,
        });
      }
      const afterHours = isAfterHours(config, at);
      const opening = openingFor(config, afterHours, {
        // A call that goes to the LiveKit agent first is opened by the agent;
        // a LiveKit business the hand-off cannot reach gets the backup voice.
        spokenLanguage:
          (!usesLivekit(config) || skipAgent) &&
          hearsCallerLanguage(
            config,
            config.voiceEngine === "livekit" ? "backup" : "first",
          ),
      });
      const draft: CallSession = {
        id: `rcs_${randomUUID()}`,
        callSid: input.callSid,
        configId: config.id,
        clientAccountId: config.clientAccountId,
        fromE164: normalizeProviderNumber(input.fromE164),
        toE164: normalizeProviderNumber(input.toE164),
        activity: {
          provider: "twilio",
          direction: "inbound",
          origin: "incoming",
        },
        // Every call starts in French when French is enabled; see language-select.ts.
        language: opening.language,
        status:
          routing.action === "ring_human" || policy.kind === "personal_transfer"
            ? "transferring"
            : policy.kind !== "ai"
              ? "completed"
              : "in_progress",
        step:
          (policy.kind !== "ai" && policy.kind !== "personal_transfer") ||
          routing.action === "voicemail"
            ? "done"
            : opening.step,
        afterHours,
        ...(opening.autoLanguage ? { flags: { autoLanguage: true } } : {}),
        slots: {},
        turns: [],
        silenceCount: 0,
        callerTurnCount: 0,
        transfers:
          policy.kind === "personal_transfer"
            ? [
                {
                  at: at.toISOString(),
                  targetId: "personal",
                  targetName:
                    config.defaultLanguage === "fr" ? "l'équipe" : "the team",
                  phoneE164: policy.transferE164,
                  reason: "personal_contact",
                  status: "dialing",
                },
              ]
            : routing.action === "ring_human"
            ? [
                {
                  at: at.toISOString(),
                  targetId: "primary",
                  targetName:
                    config.defaultLanguage === "fr" ? "l'équipe" : "the team",
                  phoneE164: routing.phoneE164,
                  reason:
                    routing.reason === "overflow_ring"
                      ? "overflow_ring"
                      : "human_first",
                  status: "dialing",
                  continueWithAi: routing.then === "ai",
                },
              ]
            : [],
        notifications: [],
        routing: compactRouting({
          mode: config.aiCallMode,
          method: config.routingMethod,
          screened:
            routing.action === "ring_human" && config.callScreening === true
              ? true
              : undefined,
          handoff: skipAgent
            ? {
                target: "livekit",
                status: "failed",
                at: at.toISOString(),
                failure: "skipped",
              }
            : handsOff
              ? { target: "livekit", status: "dialing", at: at.toISOString() }
              : undefined,
          callerPolicy: policy.kind === "ai" ? undefined : policy.kind,
          forwardedFrom: input.forwardedFromE164?.trim() || undefined,
          // Personal / withheld callers are the owner's own business: no
          // summary, no SMS recovery, no CRM lead.
          quiet: policy.kind !== "ai" ? true : undefined,
        }),
        startedAt: at.toISOString(),
        updatedAt: at.toISOString(),
        version: 1,
      };

      const { session, created } =
        await deps.store.insertSessionIfAbsent(draft);

      // Twilio retries replay the same decision: the policy depends only on
      // the caller ID and the saved config.
      if (policy.kind === "personal_message") {
        return policyMessagePlan(config, session.id, "personal");
      }
      if (policy.kind === "unknown_message") {
        return policyMessagePlan(config, session.id, "unknown");
      }
      if (policy.kind === "personal_end") {
        return hangupPlan(session.id);
      }
      // Decided again on a retry: a voicemail prompt can simply be repeated.
      if (routing.action === "voicemail" && session.status === "in_progress") {
        return scheduledVoicemailPlan(config, session);
      }

      if (!created) {
        // Twilio retry of the same call: repeat the current question.
        if (session.status === "transferring") {
          const last = session.transfers.at(-1);
          if (last) {
            return {
              sessionId: session.id,
              verbs: [
                {
                  verb: "dial",
                  next: "dial",
                  phoneE164: last.phoneE164,
                  timeoutSeconds: config.humanRingTimeoutSeconds ?? 25,
                  callerIdE164: config.phoneNumberE164,
                  screen: session.routing?.screened === true ? true : undefined,
                },
              ],
            };
          }
        }
        if (session.routing?.handoff?.status === "dialing") {
          return sipHandoffPlan(config, session);
        }
        // At the language menu a retry plays the menu again, not a question.
        const retryPrompts =
          session.step === "language"
            ? [
                {
                  text: greetingStatement(config, session.language),
                  lang: session.language,
                },
                ...languageMenuPrompts(),
              ]
            : [
                {
                  text: questionForStep(
                    session.step,
                    session.language,
                    session,
                    session.slots,
                  ),
                },
              ];
        return {
          sessionId: session.id,
          verbs: [listen(config, session, retryPrompts)],
        };
      }

      if (policy.kind === "personal_transfer") {
        return {
          sessionId: session.id,
          verbs: [
            {
              verb: "dial",
              next: "dial",
              phoneE164: policy.transferE164,
              timeoutSeconds: config.humanRingTimeoutSeconds ?? 25,
              callerIdE164: config.phoneNumberE164,
            },
          ],
        };
      }

      if (routing.action === "ring_human") {
        return {
          sessionId: session.id,
          verbs: [
            {
              verb: "dial",
              next: "dial",
              phoneE164: routing.phoneE164,
              timeoutSeconds: routing.timeoutSeconds,
              callerIdE164: config.phoneNumberE164,
              screen: session.routing?.screened === true ? true : undefined,
            },
          ],
        };
      }

      if (session.routing?.handoff?.status === "dialing") {
        return sipHandoffPlan(config, session);
      }

      const prompts = opening.prompts;
      const greeted = await save({
        ...session,
        turns: prompts.map((p) =>
          turn("agent", p.text, { action: "greet", brain: "rules" }),
        ),
      });
      return {
        sessionId: greeted.id,
        verbs: [listen(config, greeted, prompts)],
      };
    },

    /** Speech / DTMF result from a <Gather>. */
    async handleGather(input: {
      sessionId: string;
      speech: string;
      digits?: string;
      confidence?: number;
      defer?: DeferFn;
      callSid?: string;
      /** The language the streaming voice heard this turn in, when it says. */
      heardLanguage?: ReceptionistLanguage;
    }): Promise<VoicePlan> {
      // withSession may re-run the mutation on a conflict; alerts must not double-send.
      let deferred = false;
      const deferOnce: DeferFn | undefined = input.defer
        ? (task) => {
            if (deferred) return;
            deferred = true;
            input.defer!(task);
          }
        : undefined;
      const plan = await withSession<VoicePlan>(
        input.sessionId,
        async (session) => {
          const config = configFor(session);
          if (!config)
            return {
              session: null,
              result: failSafePlan(null, session.id, session.language, {
                clientAccountId: session.clientAccountId,
                operation: "handle_gather",
              }),
            };
          if (session.status !== "in_progress" || session.step === "done") {
            return { session: null, result: hangupPlan(session.id) };
          }

          const speech = input.speech.trim();
          const digits = input.digits?.replace(/[^\d*#]/g, "") || undefined;
          const heard = speech || digits || "";

          // Language menu: the caller pressed nothing. Stay in French and ask
          // what they need — a quiet line here is the normal French path.
          if (!heard && session.step === "language") {
            const r = continueInLanguage(config, session, session.language, {
              chosen: false,
            });
            return { session: r.session, result: r.plan };
          }

          if (!heard) {
            const silenceCount = session.silenceCount + 1;
            if (silenceCount >= MAX_SILENT_TURNS) {
              // Nobody is answering. During a booking the details are already
              // in, so hand them to the team; otherwise end politely.
              if (session.step === "offer_slot" && session.booking) {
                const r = fallBackToRequest(
                  config,
                  { ...session, silenceCount },
                  "no_answer",
                );
                return { session: r.session, result: r.plan };
              }
              const lang = session.language;
              const reply = phrase("silenceGoodbye", lang);
              const next: CallSession = {
                ...session,
                silenceCount,
                step: "done",
                turns: [
                  ...session.turns,
                  turn("system", "silence → goodbye"),
                  turn("agent", reply, { action: "end_call", brain: "guardrail" }),
                ],
              };
              return {
                session: next,
                result: {
                  sessionId: next.id,
                  verbs: [say(config, lang, reply), { verb: "hangup" }],
                },
              };
            }
            const next: CallSession = { ...session, silenceCount };
            const lang = session.language;
            const prompts =
              session.step === "language"
                ? languageMenuPrompts()
                : session.step === "offer_slot" && session.booking
                  ? [
                      {
                        text: phrase("offerRepeat", lang, {
                          options: readOptions(session.booking.offered),
                        }),
                      },
                    ]
                  : [
                      { text: phrase("stillThere", lang) },
                      {
                        text: questionForStep(
                          session.step,
                          lang,
                          session,
                          session.slots,
                        ),
                      },
                    ];
            return {
              session: next,
              result: {
                sessionId: session.id,
                verbs: [listen(config, next, prompts)],
              },
            };
          }

          let next: CallSession = {
            ...session,
            silenceCount: 0,
            callerTurnCount: session.callerTurnCount + 1,
            turns: [
              ...session.turns,
              turn("caller", speech || `[DTMF ${digits}]`, {
                confidence: input.confidence,
              }),
            ],
          };

          // Language menu. Only the keypad chooses here; speech that is a plain
          // request for a language is honoured, any other speech is the reason.
          let reasonPrefix = "";
          // The caller talked English instead of pressing 1: keep their words as the
          // reason, stay in French, and tell them once that a key is waiting.
          let offerEnglish = false;
          if (next.step === "language") {
            const pressed = languageForDigits(digits);
            const spoken = digits ? null : detectLanguageSwitch(speech);
            const picked = pressed ?? spoken;
            const lockedLanguage =
              picked && config.languages.includes(picked) ? picked : null;
            if (lockedLanguage) {
              const r = continueInLanguage(config, next, lockedLanguage, {
                chosen: true,
              });
              return { session: r.session, result: r.plan };
            }
            if (next.flags?.autoLanguage) {
              // Opened like the LiveKit agent: no menu, no "press 1". The
              // language the caller was heard in is the language of the call,
              // and what they said is already their reason for calling.
              const spokenIn =
                input.heardLanguage &&
                config.languages.includes(input.heardLanguage)
                  ? input.heardLanguage
                  : next.language;
              if (digits || isGreetingOnly(speech)) {
                const r = continueInLanguage(config, next, spokenIn, {
                  chosen: false,
                });
                return { session: r.session, result: r.plan };
              }
              next = {
                ...next,
                language: spokenIn,
                step: "reason",
                flags: { ...next.flags, languageLocked: true },
              };
              reasonPrefix = afterHoursNotice(config, next);
            }
          }
          if (next.step === "language") {
            const confident =
              input.confidence === undefined ||
              input.confidence >= minAsrConfidence();
            if (digits || isGreetingOnly(speech)) {
              // A stray key or just "Bonjour": carry on in French.
              const r = continueInLanguage(config, next, next.language, {
                chosen: false,
              });
              return { session: r.session, result: r.plan };
            }
            if (!confident && !next.flags?.englishHinted) {
              // Possibly an English speaker the French recognizer cannot follow.
              const r = askAgainWithEnglishHint(config, next);
              return { session: r.session, result: r.plan };
            }
            // The caller skipped the menu and started explaining: that is the reason.
            reasonPrefix = afterHoursNotice(config, next);
            offerEnglish =
              next.language === "fr" &&
              config.languages.includes("en") &&
              !next.flags?.englishHinted &&
              looksEnglish(speech);
            next = {
              ...next,
              step: "reason",
              flags: offerEnglish
                ? { ...next.flags, englishHinted: true }
                : next.flags,
            };
          }

          // Out loud, any time: "in English please" / "en français".
          if (next.step !== "language" && !digits && speech) {
            const wanted = detectLanguageSwitch(speech);
            if (wanted && config.languages.includes(wanted)) {
              const r = switchLanguageMidCall(config, next, wanted);
              return { session: r.session, result: r.plan };
            }
          }
          // The keypad hint "For English, press 1" given after an unclear French turn.
          if (
            digits === "1" &&
            next.language === "fr" &&
            next.flags?.englishHinted &&
            next.step !== "offer_slot" &&
            next.step !== "callback_number" &&
            config.languages.includes("en")
          ) {
            const r = switchLanguageMidCall(config, next, "en");
            return { session: r.session, result: r.plan };
          }

          // Emergency guardrail — deterministic, before any brain.
          if (
            EMERGENCY_SCREEN_STEPS.has(session.step) ||
            next.step === "reason"
          ) {
            const { classification } = classifyUrgency({
              issueDescription: speech,
              rubric: config.urgencyRubric,
              at: clock.now(),
            });
            if (classification.source !== "uncertain:short_description") {
              next = {
                ...next,
                urgency: mergeUrgency(next.urgency, classification),
              };
            }
            const alreadyHandled =
              next.transfers.some((t) => t.reason === "emergency") ||
              session.intent === "emergency";
            if (classification.level === "critical" && !alreadyHandled) {
              const r = await runEmergencyPath(config, next, speech, deferOnce);
              return { session: r.session, result: r.plan };
            }
          }

          // The recognizer was not sure what it heard: ask again rather than
          // guess a name, an address or a phone number. Bounded, so a noisy
          // line cannot trap the caller in a loop.
          if (
            speech &&
            !digits &&
            CLARIFY_STEPS.has(next.step) &&
            input.confidence !== undefined &&
            input.confidence < minAsrConfidence() &&
            (next.unclearCount ?? 0) < MAX_UNCLEAR_TURNS
          ) {
            if (
              next.language === "fr" &&
              config.languages.includes("en") &&
              !next.flags?.englishHinted
            ) {
              const r = askAgainWithEnglishHint(config, next);
              return { session: r.session, result: r.plan };
            }
            const r = askPlan(
              config,
              { ...next, unclearCount: (next.unclearCount ?? 0) + 1 },
              [{ text: phrase("unclear", next.language) }],
            );
            return { session: r.session, result: r.plan };
          }

          // Phone booking runs before the turn cap: it bounds itself (a few
          // rounds of openings, a few unclear answers) and must not be cut
          // off one turn before the caller picks a time.
          if (next.step === "offer_slot") {
            const r = await answerOffer(config, next, speech, digits);
            return { session: r.session, result: r.plan };
          }
          if (
            next.step === "preferred_time" &&
            bookingReady(config, next, next.slots, next.intent)
          ) {
            const r = await beginBooking(config, next, speech);
            return { session: r.session, result: r.plan };
          }

          // Turn cap: wrap up politely with what we have.
          if (next.callerTurnCount > config.maxTurns) {
            const reply = wrapUpReply(next.language, next, next.slots);
            next = {
              ...next,
              step: "done",
              outcome: next.outcome ?? wrapUpOutcome(next, next.slots),
              turns: [
                ...next.turns,
                turn("agent", reply, {
                  action: "end_call",
                  brain: "guardrail",
                }),
              ],
            };
            return {
              session: next,
              result: {
                sessionId: next.id,
                verbs: [say(config, next.language, reply), { verb: "hangup" }],
              },
            };
          }

          const decision = await deps.brain.decide({
            config,
            session: next,
            utterance: speech,
            digits,
          });

          // The brain is about to close an appointment call without a
          // reservation (e.g. the owner turned off the preferred-time
          // question): offer real openings first.
          const collected = { ...next.slots, ...decision.slots };
          const intent = decision.intent ?? next.intent;
          if (
            decision.action.type === "end_call" &&
            bookingReady(config, next, collected, intent)
          ) {
            const r = await beginBooking(
              config,
              { ...next, slots: collected, intent },
              collected.preferredTime,
            );
            return { session: r.session, result: r.plan };
          }

          // A caller who skipped the menu still hears the after-hours notice once.
          const spoken =
            reasonPrefix && decision.action.type !== "transfer"
              ? { ...decision, reply: `${reasonPrefix} ${decision.reply}` }
              : decision;
          const applied = applyDecision(config, next, spoken);
          if (offerEnglish) appendEnglishHint(config, applied.plan);
          return { session: applied.session, result: applied.plan };
        },
        input.callSid,
      );
      return plan ?? hangupPlan(null);
    },

    /**
     * Press-1 screening on the contractor's leg of a ring-first call.
     * `prompt`: whoever answered hears the screening line. `result`: a 1
     * records the acceptance and bridges the call (empty TwiML); anything
     * else hangs up that leg, so the AI takes the caller.
     */
    async handleScreen(input: {
      sessionId: string;
      phase: "prompt" | "result";
      digits?: string;
      /** The caller's (parent) CallSid, when Twilio sends it. */
      parentCallSid?: string;
    }): Promise<VoicePlan> {
      const plan = await withSession<VoicePlan>(
        input.sessionId,
        async (session) => {
          const config = configFor(session);
          const ringing =
            !session.finalizedAt &&
            session.status === "transferring" &&
            session.routing?.screened === true &&
            session.transfers.at(-1)?.status === "dialing";
          if (!config || !ringing) {
            return { session: null, result: hangupPlan(session.id) };
          }
          if (input.phase === "prompt") {
            const line = screeningPrompt(config);
            return {
              session: null,
              result: {
                sessionId: session.id,
                verbs: [
                  {
                    verb: "gather",
                    next: "screen_result",
                    language: line.lang,
                    prompts: [
                      {
                        text: line.text,
                        voice: voiceOf(config, line.lang),
                        language: line.lang,
                        speed: config.speakingSpeed,
                      },
                    ],
                    input: ["dtmf"],
                    timeoutSeconds: 6,
                    numDigits: 1,
                  },
                  { verb: "hangup" },
                ],
              },
            };
          }
          if ((input.digits ?? "").trim() !== "1") {
            return { session: null, result: hangupPlan(session.id) };
          }
          const next: CallSession = {
            ...session,
            routing: { ...session.routing, acceptedAt: nowIso() },
          };
          // No verbs: the answered leg is bridged to the caller.
          return { session: next, result: { sessionId: session.id, verbs: [] } };
        },
        input.parentCallSid,
      );
      return plan ?? hangupPlan(null);
    },

    /** <Dial action> — result of a live transfer. */
    async handleDialResult(input: {
      sessionId: string;
      dialStatus: string;
      durationSeconds?: number;
      callSid?: string;
      /**
       * The caller's own leg status. "completed" here means the caller already
       * hung up, so nothing may be spoken or dialed any more.
       */
      callStatus?: string;
    }): Promise<VoicePlan> {
      const plan = await withSession<VoicePlan>(
        input.sessionId,
        async (session) => {
          const config = configFor(session);
          if (!config) return { session: null, result: hangupPlan(session.id) };
          // A late or repeated callback for a call that already ended (the
          // status callback won the race) must not restart anything.
          if (session.finalizedAt || session.status === "completed") {
            return { session: null, result: hangupPlan(session.id) };
          }
          const last = session.transfers.at(-1);
          const status = input.dialStatus.toLowerCase();
          const callerGone = ["completed", "canceled"].includes(
            (input.callStatus ?? "").toLowerCase(),
          );
          let mapped: TransferAttempt["status"] =
            status === "completed" || status === "answered"
              ? "completed"
              : status === "busy"
                ? "busy"
                : status === "no-answer"
                  ? "no_answer"
                  : "failed";

          // 1) Hand-off to the LiveKit agent. LiveKit answering is the only
          //    way this leg completes; the agent reports the conversation
          //    itself, so this routing record stays quiet.
          if (session.routing?.handoff?.status === "dialing") {
            // LiveKit answers once the agent joins, but an agent whose voice
            // cannot start (no model credits, provider down) gives up and hangs
            // up within seconds. Twilio reports that as an answered leg, and
            // the caller, still on the line, would be dropped. A leg the agent
            // ended that quickly cannot have been a conversation: the
            // bilingual greeting alone takes about 5 s.
            const agentDropped =
              mapped === "completed" &&
              !callerGone &&
              input.durationSeconds !== undefined &&
              input.durationSeconds < LIVEKIT_MIN_ANSWERED_SECONDS;
            if (mapped === "completed" && !agentDropped) {
              const next: CallSession = {
                ...session,
                status: "completed",
                step: "done",
                outcome: session.outcome ?? "transferred",
                endedAt: nowIso(),
                routing: {
                  ...session.routing,
                  handoff: { ...session.routing.handoff, status: "connected" },
                  quiet: true,
                },
                turns: [...session.turns, turn("system", "livekit_handoff_connected")],
              };
              return { session: next, result: hangupPlan(session.id) };
            }
            const errorCode = agentDropped
              ? "LIVEKIT_AGENT_DROPPED"
              : "LIVEKIT_HANDOFF_FAILED";
            logReceptionistDiagnostic({
              event: "webhook_failed",
              code: errorCode,
              callSid: session.callSid,
              step: `dial_${status.replace(/[^a-z-]/g, "").slice(0, 20)}`,
            });
            const failedRouting = {
              ...session.routing,
              handoff: {
                ...session.routing.handoff,
                status: "failed" as const,
                at: nowIso(),
                failure: callerGone
                  ? ("caller_left" as const)
                  : agentDropped
                    ? ("dropped" as const)
                    : ("no_answer" as const),
              },
            };
            if (callerGone) {
              const next: CallSession = {
                ...session,
                step: "done",
                outcome: session.outcome ?? "caller_hung_up",
                routing: failedRouting,
              };
              return { session: next, result: hangupPlan(session.id) };
            }
            // The agent did not pick up within the answer timeout while the
            // caller waited (it is down, asleep and failing to wake, or out of
            // credits; 2026-12-01: an unanswered call rang out for 44 s and
            // nobody knew), or it picked up and dropped the caller at once.
            // Report it, which opens the platform incident and
            // raises the owners' "receptionist offline" alert (once per
            // window). A caller who hung up first proves nothing: a cold start
            // that was still on its way looks the same, so that stays quiet.
            try {
              deps.onFailure?.({
                clientAccountId: config.clientAccountId,
                operation: "livekit_handoff",
                errorCode,
              });
            } catch (err) {
              console.warn("[receptionist] failure report skipped", err);
            }
            // LiveKit unreachable: the built-in receptionist answers instead.
            return aiTakesOver(config, session, "livekit_handoff_failed", {
              routing: failedRouting,
            });
          }

          // 2) A ring-first leg that "completed" without the press-1 was a
          //    voicemail or an unattended pick-up, not the contractor.
          const ringFirst =
            last?.reason === "human_first" || last?.reason === "overflow_ring";
          let ringResult: NonNullable<CallSession["routing"]>["ringResult"];
          if (ringFirst) {
            if (mapped === "completed" && session.routing?.screened === true) {
              if (session.routing.acceptedAt) ringResult = "accepted";
              else {
                ringResult = "voicemail_or_unscreened";
                mapped = "no_answer";
              }
            } else if (mapped === "completed") ringResult = "accepted";
            else ringResult = mapped === "busy" ? "busy" : mapped === "no_answer" ? "no_answer" : "failed";
          }

          const transfers = last
            ? [...session.transfers.slice(0, -1), { ...last, status: mapped }]
            : session.transfers;
          const routing = ringResult
            ? { ...session.routing, ringResult }
            : session.routing;

          // 3) A personal contact sent to the owner's line: never the AI.
          if (last?.reason === "personal_contact") {
            const next: CallSession = {
              ...session,
              transfers,
              status: "completed",
              step: "done",
              outcome: mapped === "completed" ? "transferred" : session.outcome,
              endedAt: nowIso(),
            };
            if (mapped === "completed" || callerGone) {
              return { session: next, result: hangupPlan(session.id) };
            }
            return {
              session: next,
              result: policyMessagePlan(config, session.id, "personal"),
            };
          }

          if (mapped === "completed") {
            const next: CallSession = {
              ...session,
              transfers,
              status: "completed",
              step: "done",
              outcome:
                last?.reason === "emergency"
                  ? "emergency_transferred"
                  : "transferred",
              endedAt: nowIso(),
              // In missed-calls-only the contractor took their own call: they
              // need no summary of it, and it is not a lead to chase.
              routing:
                ringFirst && config.aiCallMode && config.aiCallMode !== "ai_answers_all"
                  ? { ...routing, quiet: true }
                  : routing,
            };
            return { session: next, result: hangupPlan(session.id) };
          }

          // The caller hung up while the contractor's phone was ringing: a
          // missed call. Finalization owns the follow-up (missed-call text and
          // owner summary); nothing can be said on a closed line.
          if (callerGone) {
            const next: CallSession = {
              ...session,
              transfers,
              routing,
              step: "done",
              outcome: session.outcome ?? "caller_hung_up",
              endedAt: session.endedAt ?? nowIso(),
            };
            return { session: next, result: hangupPlan(session.id) };
          }

          // The AI is off for this period: nobody picked up, so take a voicemail.
          if (ringFirst && last?.continueWithAi === false) {
            const next: CallSession = {
              ...session,
              transfers,
              routing,
              status: "in_progress",
              step: "done",
            };
            return { session: next, result: scheduledVoicemailPlan(config, session) };
          }

          // Overflow / human-first ring failed → hand to the AI receptionist.
          if (last?.continueWithAi || ringFirst) {
            // Nobody picked up: the AI answers, French first, like any other call.
            return aiTakesOver(config, session, `ring_${mapped}`, {
              transfers,
              routing,
            });
          }

          // Nobody picked up on an explicit transfer: take the request instead.
          const lang = session.language;
          let next: CallSession = {
            ...session,
            transfers,
            status: "in_progress",
          };
          const step = nextMissingStep(config, next, next.slots);
          const reply = `${phrase("transferFailed", lang, { target: last?.targetName ?? "" })} ${questionForStep(step, lang, next, next.slots)}`;
          // A practice call (dashboard simulation) never alerts the owner.
          if (!isPracticeCall(session)) {
            void import("@/product/notifications/hooks").then((mod) =>
              mod.emitTransferFailed(config.clientAccountId, session.id),
            );
          }
          next = {
            ...next,
            step,
            intent: next.intent === "transfer" ? "message" : next.intent,
            turns: [
              ...next.turns,
              turn("agent", reply, { action: "ask", brain: "rules" }),
            ],
          };
          return {
            session: next,
            result: {
              sessionId: next.id,
              verbs: [listen(config, next, [{ text: reply }])],
            },
          };
        },
        input.callSid,
      );
      return plan ?? hangupPlan(null);
    },

    /** <Record action> — voicemail finished. */
    async handleVoicemail(input: {
      sessionId: string;
      recordingUrl?: string;
      durationSeconds?: number;
      callSid?: string;
    }): Promise<VoicePlan> {
      let late = false;
      const plan = await withSession<VoicePlan>(
        input.sessionId,
        async (session) => {
          const config = configFor(session);
          const lang = session.language;
          // The caller hung up while recording and the call was closed first: its
          // summary went out without the message.
          late = Boolean(
            session.finalizedAt && input.recordingUrl && !session.recordingUrl,
          );
          const next: CallSession = {
            ...session,
            step: "done",
            recordingUrl: input.recordingUrl ?? session.recordingUrl,
            outcome: input.recordingUrl
              ? voicemailOutcome(session)
              : (session.outcome ?? "voicemail"),
            turns: [
              ...session.turns,
              turn("system", `voicemail ${input.durationSeconds ?? "?"}s`),
            ],
          };
          const verbs: VoiceVerb[] = config
            ? [
                say(config, lang, phrase("voicemailThanks", lang)),
                { verb: "hangup" },
              ]
            : [{ verb: "hangup" }];
          return { session: next, result: { sessionId: session.id, verbs } };
        },
        input.callSid,
      );
      if (plan && late) await alertOwnerOfVoicemail(input.sessionId);
      return plan ?? hangupPlan(null);
    },

    /**
     * <Record action> of a message taken without a call record: the line was off,
     * not loaded, or the store was down when the call came in. The call id and the
     * dialed number still say whose message it is. One that belongs to nobody we
     * can find opens an incident; the recording stays at the provider under its
     * call id.
     */
    async handleUnlinkedVoicemail(input: {
      callSid: string;
      fromE164: string;
      toE164: string;
      recordingUrl?: string;
      durationSeconds?: number;
      /** Runs the owner's alert after the caller's answer. */
      defer?: DeferFn;
    }): Promise<VoicePlan> {
      const unlinked = (code: string, error?: unknown): VoicePlan => {
        logReceptionistDiagnostic({
          event: "orphan_voicemail",
          code,
          callSid: input.callSid,
          dialedNumber: input.toE164,
          ...(error === undefined ? {} : { error }),
        });
        reportPlatformFailure("voicemail", "VOICEMAIL_NOT_LINKED");
        return hangupPlan(null);
      };
      if (!input.callSid) return unlinked("MISSING_CALL_SID");
      if (!input.recordingUrl) return hangupPlan(null);
      try {
        let session = await deps.store.getSessionByCallSid(input.callSid);
        let config = session ? await configForStored(session) : null;
        if (!session) {
          config = resolveConfig(input.toE164);
          if (!config) {
            const line = await lookupLine(input.toE164);
            config = line?.kind === "found" ? line.config : null;
          }
          if (!config) return unlinked("NO_BUSINESS_FOR_NUMBER");
          const at = clock.now();
          const startedAt = new Date(
            at.getTime() - (cleanDuration(input.durationSeconds) ?? 0) * 1000,
          );
          ({ session } = await deps.store.insertSessionIfAbsent(
            bareSession(config, input, startedAt, {
              status: "completed",
              step: "done",
              outcome: "voicemail",
              endedAt: at.toISOString(),
              finalizedAt: at.toISOString(),
              activity: {
                provider: "twilio",
                direction: "inbound",
                origin: "declined",
                declinedCode: "RECEPTIONIST_UNAVAILABLE",
              },
            }),
          ));
        }
        const saved = await update(session.id, (latest) =>
          latest.recordingUrl
            ? latest
            : {
                ...latest,
                recordingUrl: input.recordingUrl,
                outcome: voicemailOutcome(latest),
                turns: [
                  ...latest.turns,
                  turn("system", `voicemail ${input.durationSeconds ?? "?"}s`),
                ],
              },
        );
        // Still open: its ending is on its way and carries the message to the owner.
        if (saved?.finalizedAt) {
          const id = saved.id;
          const alert = () => alertOwnerOfVoicemail(id);
          if (input.defer) input.defer(alert);
          else await alert();
        }
        return config
          ? {
              sessionId: null,
              verbs: [
                say(
                  config,
                  session.language,
                  phrase("voicemailThanks", session.language),
                ),
                { verb: "hangup" },
              ],
            }
          : hangupPlan(null);
      } catch (err) {
        return unlinked("VOICEMAIL_SAVE_FAILED", err);
      }
    },

    /**
     * Call StatusCallback: finalize on a terminal status.
     *
     * Safe to repeat and to receive out of order:
     *  - the same callback again changes nothing (one record per call id, and
     *    finalizing is claimed once);
     *  - a callback for a call that was never saved (the "incoming" webhook
     *    failed, or this arrived first) creates the record from the callback's
     *    own From / To / duration, so the call is not lost;
     *  - a callback that arrives after the call was finalized (the stale-call
     *    sweep got there first) only fills in what is still blank, so the real
     *    duration and provider status are kept without a second summary.
     */
    async handleCallStatus(input: {
      callSid: string;
      callStatus: string;
      durationSeconds?: number;
      /** Twilio From / To, so a callback that has no saved call can still record it. */
      fromE164?: string;
      toE164?: string;
      /**
       * Record the call when none is saved. Only for the inbound call's own
       * callback: a callback for a leg the platform dialed out is not a call
       * to this business.
       */
      createIfMissing?: boolean;
    }): Promise<{ finalized: boolean; session: CallSession | null }> {
      const status = input.callStatus.toLowerCase();
      if (!TERMINAL_CALL_STATUSES.has(status))
        return { finalized: false, session: null };
      const duration = cleanDuration(input.durationSeconds);

      let existing = await deps.store.getSessionByCallSid(input.callSid);
      let createdHere = false;
      if (!existing) {
        const config =
          input.createIfMissing && input.toE164
            ? (resolveConfig(input.toE164) ??
              (await lookupLine(input.toE164).then((line) =>
                line?.kind === "found" ? line.config : null,
              )))
            : null;
        if (!config) {
          // Not attributable to a business: nothing is recorded, nothing guessed.
          logReceptionistDiagnostic({
            event: "status_unmatched",
            code: "NO_ENABLED_CONFIG_FOR_NUMBER",
            callSid: input.callSid,
            dialedNumber: input.toE164,
          });
          return { finalized: false, session: null };
        }
        const endedAt = clock.now();
        // The callback reports when the call ended and how long it lasted;
        // the start is that end minus the duration, and the record says so.
        const startedAt =
          duration !== undefined
            ? new Date(endedAt.getTime() - duration * 1000)
            : endedAt;
        const inserted = await deps.store.insertSessionIfAbsent(
          bareSession(
            config,
            {
              callSid: input.callSid,
              fromE164: input.fromE164 ?? "",
              toE164: input.toE164 ?? "",
            },
            startedAt,
            {
              activity: {
                provider: "twilio",
                direction: "inbound",
                origin: "status_callback",
                ...(duration !== undefined ? { startDerived: true as const } : {}),
              },
            },
          ),
        );
        existing = inserted.session;
        createdHere = inserted.created;
      }

      try {
        await withSession(existing.id, async (session) => {
          const activity: CallSession["activity"] = {
            provider: "twilio",
            direction: "inbound",
            origin: "incoming",
            ...session.activity,
            providerStatus: session.activity?.providerStatus ?? status,
          };
          if (session.finalizedAt) {
            const missing =
              (session.durationSeconds === undefined && duration !== undefined) ||
              session.activity?.providerStatus === undefined;
            if (!missing) return { session: null, result: null };
            return {
              session: {
                ...session,
                durationSeconds: session.durationSeconds ?? duration,
                activity,
              },
              result: null,
            };
          }
          return {
            session: {
              ...session,
              durationSeconds: duration ?? session.durationSeconds,
              endedAt: session.endedAt ?? nowIso(),
              status:
                status === "failed" && !session.outcome
                  ? "failed"
                  : session.status,
              outcome:
                session.outcome ??
                (status === "failed" ? "failed" : "caller_hung_up"),
              activity,
            },
            result: null,
          };
        });
      } catch (err) {
        // A concurrent duplicate callback won the race; finalizeSession below is
        // idempotent (claims finalizedAt), so this best-effort update can lose.
        if (!isConflictError(err)) throw err;
      }
      const session = await finalizeSession(existing.id);
      // Declined, invited to leave a message, and none came.
      if (session?.activity?.origin === "declined" && !session.recordingUrl)
        await alertOwnerOfUnhandledCall(existing.id);
      // A call known only from this callback was never handled: tell the owner,
      // once (only the request that saved the record gets here).
      if (createdHere) await alertOwnerOfUnhandledCall(existing.id);
      return { finalized: Boolean(session?.finalizedAt), session };
    },

    finalizeSession,

    /**
     * The call ended, but a message the caller left may still be on its way from the
     * provider: waiting a moment puts it in the one summary the owner gets.
     */
    async mayStillGetVoicemail(callSid: string): Promise<boolean> {
      const session = await deps.store.getSessionByCallSid(callSid);
      if (!session || session.recordingUrl) return false;
      // A declined call is saved as finished, and not yet announced.
      const held = session.activity?.origin === "declined" && !session.summary;
      if (session.finalizedAt && !held) return false;
      return configFor(session)?.callRecordingEnabled !== false;
    },

    /**
     * Maintenance: finalize calls whose status callback never arrived, finish
     * the follow-up of calls a stopped server left behind, and purge transcripts
     * past each profile's retention window. One bad call never blocks the rest.
     */
    async tick(input: { staleAfterMs?: number } = {}): Promise<{
      finalized: number;
      resumed: number;
      purged: number;
    }> {
      const now = clock.now();
      const staleBefore = new Date(
        now.getTime() - (input.staleAfterMs ?? 30 * 60 * 1000),
      ).toISOString();
      const finishQuietly = async (call: CallSession) => {
        try {
          return await finalizeSession(call.id);
        } catch (err) {
          logReceptionistDiagnostic({
            event: "call_record_failed",
            code: "CALL_FINALIZE_FAILED",
            callSid: call.callSid,
            error: err,
          });
          return null;
        }
      };
      // Declined calls still waiting for a message or an end that never came.
      // alertOwnerOfUnhandledCall announces each one once and never throws.
      for (const call of await deps.store.listSessions({ limit: 200 })) {
        const age = now.getTime() - Date.parse(call.startedAt);
        if (
          call.activity?.origin === "declined" &&
          !call.summary &&
          age > 30 * 60 * 1000 &&
          age < 24 * 60 * 60 * 1000
        )
          await alertOwnerOfUnhandledCall(call.id);
      }
      let finalized = 0;
      for (const stale of await deps.store.listStaleUnfinalized(
        staleBefore,
        50,
      )) {
        const done = await finishQuietly(stale);
        if (done?.finalizedAt) finalized += 1;
      }
      let resumed = 0;
      for (const waiting of await deps.store.listPendingFollowUps(
        new Date(now.getTime() - FOLLOW_UP_WINDOW_MS).toISOString(),
        now.toISOString(),
        50,
      )) {
        const done = await finishQuietly(waiting);
        if (done?.followUp?.status === "done") resumed += 1;
      }
      let purged = 0;
      for (const config of deps.configs()) {
        const before = new Date(
          now.getTime() - config.transcriptRetentionDays * 86_400_000,
        ).toISOString();
        purged += await deps.store.purgeTranscripts(config.id, before);
      }
      return { finalized, resumed, purged };
    },
  };
}
