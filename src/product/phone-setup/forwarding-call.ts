/**
 * The one real call a forwarding check places, through Twilio.
 *
 * It is always placed from TradeCatch's own checking number
 * (FORWARDING_CHECK_FROM_E164). While that is not set, nothing is ever dialed
 * and every caller is an ordinary caller.
 */

import type { AiCallMode } from "@/product/telephony/types";
import type { SettledStatus } from "./forwarding-check-store";

const E164 = /^\+[1-9]\d{7,14}$/;

export function forwardingCheckNumber(env: NodeJS.ProcessEnv = process.env): string | null {
  const value = env.FORWARDING_CHECK_FROM_E164?.trim() ?? "";
  return E164.test(value) ? value : null;
}

/** Same number, however the phone network wrote it ("5145550142", "+15145550142"). */
export function isForwardingCheckCaller(
  from: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const own = forwardingCheckNumber(env);
  if (!own || !from) return false;
  const digits = (s: string) => s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return digits(from) === digits(own);
}

export type CallState = { status: string; answeredBy: string | null };

export type ForwardingCaller = {
  place(input: { to: string; from: string }): Promise<string>;
  read(callSid: string): Promise<CallState>;
};

/** Heard only if a person or a voicemail picks up instead of the receptionist. */
const SPOKEN =
  '<Response><Say voice="Polly.Gabrielle-Neural" language="fr-CA">Ceci est une vérification automatique de votre renvoi d’appels par TradeCatch. Vous pouvez raccrocher.</Say>' +
  '<Say voice="Polly.Joanna-Neural" language="en-US">This is an automatic TradeCatch check of your call forwarding. You can hang up.</Say><Hangup/></Response>';

export function createTwilioForwardingCaller(
  env: NodeJS.ProcessEnv = process.env,
): ForwardingCaller | null {
  const sid = env.TWILIO_ACCOUNT_SID?.trim();
  const token = env.TWILIO_AUTH_TOKEN?.trim();
  if (!sid || !token) return null;
  const base = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls`;
  const authorization = `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`;
  const request = async (url: string, init: RequestInit = {}) => {
    const res = await fetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: authorization },
      signal: AbortSignal.timeout(10_000),
    });
    // The provider's own text can carry account details: status only.
    if (!res.ok) throw new Error(`Twilio call request failed: ${res.status}`);
    return (await res.json()) as { sid?: string; status?: string; answered_by?: string | null };
  };
  return {
    async place({ to, from }) {
      const call = await request(`${base}.json`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          To: to,
          From: from,
          Twiml: SPOKEN,
          // Longer than a carrier waits before it forwards an unanswered call.
          Timeout: "55",
          TimeLimit: "60",
          MachineDetection: "Enable",
        }),
      });
      if (!call.sid) throw new Error("Twilio call request returned no id");
      return call.sid;
    },
    async read(callSid) {
      const call = await request(`${base}/${encodeURIComponent(callSid)}.json`);
      return { status: call.status ?? "", answeredBy: call.answered_by ?? null };
    },
  };
}

/**
 * What a finished call that never came back to TradeCatch says.
 * Null while it is still going on.
 */
export function outcomeOf(call: CallState): SettledStatus | null {
  switch (call.status) {
    case "completed":
      // The carrier's voicemail took it, so the call was not forwarded.
      return call.answeredBy?.startsWith("machine") ? "not_forwarded" : "answered";
    case "no-answer":
      return "not_forwarded";
    case "busy":
      return "busy";
    case "failed":
    case "canceled":
      return "failed";
    default:
      return null;
  }
}

/** Weekdays 10:00 to 15:59 for the business: never an evening or a weekend. */
function inCallingHours(at: Date, timezone: string): boolean {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour"));
  return !["Sat", "Sun"].includes(get("weekday")) && hour >= 10 && hour < 16;
}

const HOUR = 3_600_000;
export const WEEK_MS = 7 * 24 * HOUR;

/** The first allowed time at least `delayMs` from now. */
export function nextCheckAt(now: Date, delayMs: number, timezone: string): string {
  let at = new Date(now.getTime() + delayMs);
  for (let i = 0; i < 24 * 4 && !inCallingHours(at, timezone); i += 1) {
    at = new Date(at.getTime() + HOUR);
  }
  return at.toISOString();
}

export const mayCallNow = (now: Date, timezone: string) => inCallingHours(now, timezone);

/** With "answer every call" the phone must not ring at all, so any answer there is a failure. */
export function provesFailure(status: SettledStatus, mode: AiCallMode): boolean {
  return status === "not_forwarded" || (status === "answered" && mode === "ai_answers_all");
}
