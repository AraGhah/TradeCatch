import { after, NextRequest, NextResponse } from "next/server";
import { readFormParamsBounded } from "@/lib/request-body";
import { withPostgresRequestScope } from "@/lib/postgres-pool";
import { parsePhoneInput } from "@/product/crm/phone";
import { assertTwilioWebhook } from "@/product/missed-call/twilio-webhook-auth";
import {
  logReceptionistDiagnostic,
  logWebhookPhaseEntered,
  receptionistErrorCode,
} from "@/product/receptionist/diagnostics";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import {
  recordCallStatus,
  waitForVoicemail,
} from "@/product/receptionist/status-recorder";
import type {
  CallSession,
  ReceptionistConfig,
  VoicePlan,
} from "@/product/receptionist/types";
import {
  renderTwiml,
  type TwimlCallbackUrl,
} from "@/product/receptionist/voice";
import {
  relayAnswers,
  relayDetectsLanguage,
  relayVoicesFromEnv,
  renderConversationRelayTwiml,
  type RelayLeg,
} from "@/product/telephony/conversation-relay";
import { planToRelay } from "@/product/telephony/relay-plan";
import { takeForwardingCheckCall } from "@/product/phone-setup/forwarding-check";
import { forwardingCheckDeps } from "@/product/phone-setup/runtime";
import { callEventId } from "@/product/telephony/call-events";
import {
  recordDialEvents,
  recordFinalEvents,
} from "@/product/telephony/call-timeline";
import { getTelephonyRuntime } from "@/product/telephony/runtime";

export const dynamic = "force-dynamic";

/**
 * AI Receptionist Twilio webhooks.
 *
 * Point the Twilio number at:
 * - A call comes in        → POST /api/twilio/voice/receptionist/incoming
 * - Call status changes    → POST /api/twilio/voice/receptionist/status
 * `gather`, `dial` and `voicemail` are TwiML action callbacks the engine emits.
 * `screen` / `screen_result` run on the contractor's leg of a ring-first
 * call (press 1 to take it), so a voicemail pick-up is never "answered".
 */
const STEPS = new Set([
  "incoming",
  "gather",
  "dial",
  "voicemail",
  "status",
  "screen",
  "screen_result",
]);

function xml(body: string) {
  return new NextResponse(body, {
    status: 200,
    headers: { "Content-Type": "text/xml; charset=utf-8" },
  });
}

function emptyTwiml() {
  return xml(`<?xml version="1.0" encoding="UTF-8"?><Response></Response>`);
}

async function parseForm(
  request: NextRequest,
): Promise<Record<string, string>> {
  // Twilio form posts are a few KB. An empty parameter set can never match the
  // request signature, so an oversized/unparsable post is rejected by the
  // check that follows. Bounded (not request.formData()) so a chunked body
  // with no declared Content-Length can't force an unbounded buffer either.
  try {
    return await readFormParamsBounded(request, 256 * 1024);
  } catch {
    return {};
  }
}

/**
 * ConversationRelay (streaming ElevenLabs voice, the caller can interrupt)
 * for an AI plan, when the relay answers this leg; null keeps <Gather>. The
 * opening prompts travel with the TwiML so the socket speaks them, each in
 * its language's voice. If the relay breaks, relay-ended carries the call on
 * in the classic voice.
 */
function relayTwimlFor(
  request: NextRequest,
  plan: VoicePlan,
  session: CallSession | null,
  config: ReceptionistConfig | null,
  leg: RelayLeg,
): NextResponse | null {
  if (
    !config ||
    !plan.sessionId ||
    !plan.verbs.some((v) => v.verb === "gather") ||
    !relayAnswers(config, leg)
  ) {
    return null;
  }
  const base = (
    process.env.MISSED_CALL_PUBLIC_WEBHOOK_BASE?.trim() ||
    request.nextUrl.origin
  ).replace(/\/$/, "");
  const wsUrl = `${base.replace(/^http/, "ws")}/api/voice/socket?session=${encodeURIComponent(plan.sessionId)}`;
  const lang = session?.language || config.defaultLanguage;
  // Listening for any language only while the engine is still deciding it.
  const detectLanguage =
    relayDetectsLanguage() &&
    session?.flags?.autoLanguage === true &&
    session.step === "language";
  const intro = planToRelay(plan);
  return xml(
    renderConversationRelayTwiml({
      websocketUrl: wsUrl,
      language: lang,
      actionUrl: `${base}/api/webhooks/twilio/relay-ended`,
      sessionId: plan.sessionId,
      intro: detectLanguage ? { ...intro, language: "multi" } : intro,
      voices: relayVoicesFromEnv(),
      detectLanguage,
    }),
  );
}

function callbackUrlFor(request: NextRequest): TwimlCallbackUrl {
  const base = (
    process.env.MISSED_CALL_PUBLIC_WEBHOOK_BASE?.trim() ||
    request.nextUrl.origin
  ).replace(/\/$/, "");
  return (step, sessionId) => {
    const url = `${base}/api/twilio/voice/receptionist/${step}`;
    return sessionId ? `${url}?session=${encodeURIComponent(sessionId)}` : url;
  };
}

/**
 * Run after the TwiML response is sent (Next `after` → Workers `waitUntil`).
 * Outside a request scope (tests, scripts) fall back to running inline so the
 * work is never silently dropped.
 */
async function deferTask(
  task: (background: boolean) => Promise<void>,
): Promise<void> {
  try {
    after(() => task(true));
  } catch {
    // The provider is waiting on this one: the task must not dawdle.
    await task(false);
  }
}

/** How long a caller may wait for a server that does not know their number to load it. */
const LINE_RELOAD_BUDGET_MS = 1200;

/**
 * refresh() never waits for another request's load, so a server that has just
 * started can hold no profiles while one is running, and every call it gets would
 * be refused. A dialed number it does not know is checked against this request's
 * own load first, for a bounded time: the caller is listening to silence.
 */
async function loadUnknownLine(
  runtime: ReturnType<typeof getReceptionistRuntime>,
  toE164: string,
): Promise<void> {
  if (!toE164 || runtime.engine.resolveConfig(toE164)) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      runtime.refresh(true),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, LINE_RELOAD_BUDGET_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function num(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ step: string }> },
) {
  const requestStartedAt = Date.now();
  // Keep every DB query this request makes on one invocation-scoped
  // connection; without this scope each query opens and tears down its own
  // socket (see src/lib/postgres-pool.ts), burning the Worker subrequest
  // budget on multi-query steps like "incoming".
  return withPostgresRequestScope(async () => {
    try {
      return await handlePost(request, context);
    } finally {
      // A genuine runtime hang (the symptom this diagnostic targets) never
      // reaches this finally block either — its absence in production logs,
      // alongside the last "webhook_phase_entered" marker that did log, is
      // itself the signal for which awaited operation never returned.
      const { step } = await context.params;
      logReceptionistDiagnostic({
        event: "webhook_completed",
        step,
        durationMs: Date.now() - requestStartedAt,
      });
    }
  });
}

async function handlePost(
  request: NextRequest,
  { params }: { params: Promise<{ step: string }> },
) {
  const { step } = await params;
  if (!STEPS.has(step)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  logWebhookPhaseEntered({ step, phase: "parse_form" });
  let form: Record<string, string>;
  try {
    form = await parseForm(request);
  } catch {
    return NextResponse.json({ error: "Invalid form" }, { status: 400 });
  }

  logWebhookPhaseEntered({
    step,
    phase: "verify_signature",
    callSid: form.CallSid,
  });
  if (!(await assertTwilioWebhook(request, form))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
  }

  // TradeCatch's own forwarding check: note that it arrived, then refuse it. It
  // is not a customer, so nothing is answered, recorded or notified.
  if (step === "incoming" || step === "status") {
    const checkCall = await takeForwardingCheckCall(forwardingCheckDeps, {
      from: form.From || form.Caller,
      to: form.To || form.Called || "",
    });
    if (checkCall) {
      return step === "status"
        ? emptyTwiml()
        : xml(
            `<?xml version="1.0" encoding="UTF-8"?><Response><Reject reason="busy"/></Response>`,
          );
    }
  }

  const callbackUrl = callbackUrlFor(request);
  const render = (plan: VoicePlan) => xml(renderTwiml(plan, callbackUrl));
  const sessionId = request.nextUrl.searchParams.get("session")?.trim() || null;

  logWebhookPhaseEntered({
    step,
    phase: "runtime_refresh",
    callSid: form.CallSid,
  });
  let runtime: ReturnType<typeof getReceptionistRuntime>;
  try {
    runtime = getReceptionistRuntime();
    // Pick up tenant profile edits / activations (cached ~30 s per instance).
    await runtime.refresh();
    if (step !== "screen" && step !== "screen_result") {
      await loadUnknownLine(runtime, form.To || form.Called || "");
    }
  } catch (bootErr) {
    // Never return this text to the caller — it is internal ops telemetry only.
    const bootErrorDetail = receptionistErrorCode(bootErr);
    logReceptionistDiagnostic({
      event: "runtime_unavailable",
      step,
      callSid: form.CallSid,
      error: bootErr,
    });
    // No runtime means no business can be identified, so owners cannot be told
    // individually; this opens a platform incident and alerts the operators.
    void deferTask(async () => {
      const { recordFailure } = await import("@/product/reliability/hooks");
      await recordFailure({
        service: "ai_receptionist",
        operation: "runtime_boot",
        errorCode: "RECEPTIONIST_RUNTIME_UNAVAILABLE",
        severity: "critical",
        retryable: true,
        detail: bootErrorDetail,
      });
    });
    if (step === "status") return emptyTwiml();
    // No runtime means no config either: generic apology + hang up.
    return xml(
      `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Gabrielle-Neural" language="fr-CA">Désolée, nous éprouvons un problème technique. Veuillez rappeler plus tard.</Say><Say voice="Polly.Joanna-Neural" language="en-US">Sorry, we are having a technical issue. Please call back later.</Say><Hangup/></Response>`,
    );
  }
  const { engine, store } = runtime;

  logWebhookPhaseEntered({ step, phase: "engine_call", callSid: form.CallSid });
  try {
    switch (step) {
      case "incoming": {
        const callSid = form.CallSid || `CA_unknown_${Date.now()}`;
        const fromE164 = form.From || form.Caller || "";
        const toE164 = form.To || form.Called || "";
        const plan = await engine.startCall({
          callSid,
          fromE164,
          toE164,
          forwardedFromE164: form.ForwardedFrom,
          // A call the receptionist declines still alerts its owner, after the
          // caller has been answered.
          defer: (task) => void deferTask(task),
        });
        const session = plan.sessionId
          ? await store.getSession(plan.sessionId)
          : null;
        const config = engine.resolveConfig(toE164);

        try {
          const orgId = config?.id.replace(/^rc_org_/, "") || "unknown";
          const events = getTelephonyRuntime().events;
          const clientAccountId =
            session?.clientAccountId || config?.clientAccountId || "unknown";
          // Each event has a stable id, so Twilio retrying this webhook (or
          // two workers handling it at once) writes each row once.
          const base = {
            organizationId: orgId,
            clientAccountId,
            callSid,
            sessionId: session?.id,
          };
          await events.append({
            ...base,
            id: callEventId(callSid, "incoming"),
            kind: "incoming",
            detail: `from=${fromE164} to=${toE164}`,
          });
          const policy = session?.routing?.callerPolicy;
          const dialing = plan.verbs.some((v) => v.verb === "dial");
          if (session) {
            // What the saved routing decided, in the same words the dashboard
            // simulation uses (`action:reason`).
            await events.append({
              ...base,
              id: callEventId(callSid, "routing_decision"),
              kind: "routing_decision",
              // Which contact matched a caller policy stays out of the log.
              detail: policy
                ? `caller_policy:${policy}`
                : dialing
                  ? `ring_human:${session.transfers[0]?.reason ?? "human_first"}`
                  : `ai:${session.afterHours ? "after_hours_ai" : "ai_first"}`,
            });
          }
          if (!policy && dialing) {
            await events.append({
              ...base,
              id: callEventId(callSid, "human_ring"),
              kind: "human_ring",
              detail: session?.routing?.screened
                ? "ring_first_screened"
                : "inbound_strategy",
            });
          } else if (!policy && session) {
            await events.append({
              ...base,
              id: callEventId(callSid, "ai_started"),
              kind: "ai_started",
              detail: plan.verbs.some((v) => v.verb === "sip_handoff")
                ? "livekit_handoff"
                : config?.voiceEngine || "gather",
            });
          }
        } catch (err) {
          logReceptionistDiagnostic({
            event: "call_event_write_failed",
            step,
            callSid,
            error: err,
          });
        }

        // A LiveKit business answered here (hand-off not configured) is on
        // its backup; a hand-off plan has no <Gather>, so it is unaffected.
        const relay = relayTwimlFor(
          request,
          plan,
          session,
          config,
          config?.voiceEngine === "livekit" ? "backup" : "first",
        );
        if (relay) return relay;

        return render(plan);
      }

      case "gather":
        if (!sessionId)
          return render({ sessionId: null, verbs: [{ verb: "hangup" }] });
        return render(
          await engine.handleGather({
            sessionId,
            speech: form.SpeechResult ?? "",
            digits: form.Digits,
            confidence: num(form.Confidence),
            defer: (task) => void deferTask(task),
            callSid: form.CallSid,
          }),
        );

      case "dial": {
        if (!sessionId)
          return render({ sessionId: null, verbs: [{ verb: "hangup" }] });
        const plan = await engine.handleDialResult({
          sessionId,
          dialStatus: form.DialCallStatus ?? "failed",
          durationSeconds: num(form.DialCallDuration),
          callSid: form.CallSid,
          callStatus: form.CallStatus,
        });
        // After the response: the caller is waiting for the next TwiML, and
        // tracking must never add to that silence.
        void deferTask(() =>
          recordDialEvents(
            { store, events: getTelephonyRuntime().events },
            sessionId,
            plan,
          ),
        );
        // The LiveKit agent did not take the call: the backup answers in the
        // streaming voice when the relay is on, else in the classic one.
        if (plan.sessionId && plan.verbs.some((v) => v.verb === "gather")) {
          const session = await store.getSession(plan.sessionId);
          if (session?.routing?.handoff?.status === "failed") {
            const relay = relayTwimlFor(
              request,
              plan,
              session,
              engine.resolveConfig(session.toE164),
              "backup",
            );
            if (relay) return relay;
          }
        }
        return render(plan);
      }

      case "screen":
      case "screen_result":
        // Runs on the contractor's leg: its CallSid is the child leg, so the
        // session is matched on the caller's ParentCallSid when Twilio sends it.
        if (!sessionId)
          return render({ sessionId: null, verbs: [{ verb: "hangup" }] });
        return render(
          await engine.handleScreen({
            sessionId,
            phase: step === "screen" ? "prompt" : "result",
            digits: form.Digits,
            parentCallSid: form.ParentCallSid || undefined,
          }),
        );

      case "voicemail":
        if (!sessionId) {
          return render(
            await engine.handleUnlinkedVoicemail({
              callSid: form.CallSid ?? "",
              fromE164: form.From || form.Caller || "",
              toE164: form.To || form.Called || "",
              recordingUrl: form.RecordingUrl,
              durationSeconds: num(form.RecordingDuration),
              defer: (task) => void deferTask(task),
            }),
          );
        }
        return render(
          await engine.handleVoicemail({
            sessionId,
            recordingUrl: form.RecordingUrl,
            durationSeconds: num(form.RecordingDuration),
            callSid: form.CallSid,
          }),
        );

      case "status": {
        const callSid = form.CallSid;
        if (callSid) {
          const callStatus = form.CallStatus ?? "";
          const durationSeconds = num(form.CallDuration);
          // A leg the platform dialed out (the owner's phone) reports with its
          // own call id and a ParentCallSid; it is not a call to this business.
          const inboundParent =
            !form.ParentCallSid &&
            !(form.Direction ?? "").startsWith("outbound");
          // Summaries + notifications can take a few seconds; respond first.
          await deferTask(async (background) => {
            if (background && inboundParent && callStatus === "completed")
              await waitForVoicemail(engine, callSid);
            await recordCallStatus(engine, {
              callSid,
              callStatus,
              durationSeconds,
              fromE164: form.From || form.Caller,
              toE164: form.To || form.Called,
              createIfMissing: inboundParent,
            });
            if (inboundParent) {
              await recordFinalEvents(
                { store, events: getTelephonyRuntime().events },
                callSid,
                callStatus,
              );
            }
          });
        }
        return emptyTwiml();
      }
    }
  } catch (err) {
    logReceptionistDiagnostic({
      event: "webhook_failed",
      step,
      callSid: form.CallSid,
      error: err,
    });
    if (step === "status") return emptyTwiml();
    let config = null;
    let language: "fr" | "en" | undefined;
    if (sessionId) {
      try {
        const session = await store.getSession(sessionId);
        if (session) {
          config =
            runtime.configs.find((c) => c.id === session.configId) ?? null;
          language = session.language;
        }
      } catch {
        /* fall through to the generic fail-safe */
      }
    }
    // The session store may be what failed: the dialed number still names the business.
    config ??= engine.resolveConfig(form.To || form.Called || "");
    // A caller told "we're sending you a text" must really get one, and only a
    // known number can be texted (blocked and anonymous callers cannot).
    const callerE164 = parsePhoneInput(form.From || form.Caller || "");
    const plan = engine.failSafePlan(config, sessionId, language, {
      operation: step,
      canText: Boolean(callerE164 && form.CallSid),
    });
    if (
      config &&
      callerE164 &&
      form.CallSid &&
      engine.failSafePromisesText(config)
    ) {
      const callSid = form.CallSid;
      await deferTask(async () => {
        await engine.sendFailSafeTextBack(config, { callerE164, callSid });
      });
    }
    return render(plan);
  }

  return emptyTwiml();
}
