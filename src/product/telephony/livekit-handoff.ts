/**
 * SIP hand-off from a Twilio webhook call to the LiveKit voice agent.
 *
 * Production numbers normally reach LiveKit straight through the Twilio
 * Elastic SIP trunk, which bypasses TradeCatch's webhooks. Missed-calls-only
 * needs TradeCatch to ring the contractor first, so such a number points at
 * the voice webhook instead, and when nobody answers, the webhook bridges the
 * caller to the same LiveKit agent with `<Dial><Sip>`.
 *
 * Configuration (all server-side env, never sent to the browser or logged):
 * - RECEPTIONIST_LIVEKIT_SIP_HOST       e.g. "abc123.sip.livekit.cloud"
 * - RECEPTIONIST_LIVEKIT_SIP_TRANSPORT  optional: "tls" | "tcp" | "udp"
 * - RECEPTIONIST_LIVEKIT_SIP_USERNAME   optional, with the password, when the
 * - RECEPTIONIST_LIVEKIT_SIP_PASSWORD   LiveKit inbound trunk uses digest auth
 * - RECEPTIONIST_LIVEKIT_SIP_SECURE     optional "1": encrypted media (SRTP) and
 *                                       signalling (TLS), required when the
 *                                       LiveKit inbound trunk's media encryption
 *                                       is REQUIRE. Twilio takes it as
 *                                       `;secure=true` on the SIP URI.
 * - RECEPTIONIST_LIVEKIT_ANSWER_TIMEOUT_SECONDS  optional, 10..15, default 15:
 *                                       how long the agent has to pick up
 *                                       before the backup answers.
 *
 * The hand-off is also the receptionist's backup: LiveKit only answers the SIP
 * leg once the agent has joined the room, so an agent that is down, asleep or
 * out of credits shows up as a `no-answer` dial, and the built-in receptionist
 * takes the caller instead of letting the line ring out.
 */

export type LivekitSipTarget = {
  host: string;
  transport?: "tls" | "tcp" | "udp";
  username?: string;
  password?: string;
  /** SRTP media + TLS signalling (Twilio `;secure=true`). */
  secure?: boolean;
};

/**
 * The longest a caller waits for the agent before the backup answers: the
 * owner's limit (2026-12-01) is 15 s, and the setting can only lower it. A
 * warm agent answers in about 1 s. On LiveKit Cloud's free plan an idle agent
 * is shut down and waking it took 15.5 s on a real call (2026-11-29; LiveKit
 * documents 10 to 20 s), so there a cold start can lose the call to the
 * backup and count as a failure; a plan that keeps the agent running avoids
 * that.
 */
export const MAX_LIVEKIT_ANSWER_TIMEOUT_SECONDS = 15;
export const DEFAULT_LIVEKIT_ANSWER_TIMEOUT_SECONDS = MAX_LIVEKIT_ANSWER_TIMEOUT_SECONDS;

export function livekitAnswerTimeoutSeconds(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = Number(env.RECEPTIONIST_LIVEKIT_ANSWER_TIMEOUT_SECONDS?.trim());
  if (!Number.isInteger(raw) || raw < 10) return DEFAULT_LIVEKIT_ANSWER_TIMEOUT_SECONDS;
  return Math.min(raw, MAX_LIVEKIT_ANSWER_TIMEOUT_SECONDS);
}

/**
 * After the agent fails a call (no pick-up, or an instant hang-up), the next
 * callers of that business go straight to the backup voice for this long
 * instead of each ringing for the whole answer timeout; the first call after
 * it tries the agent again. 0 turns the shortcut off.
 */
export const DEFAULT_LIVEKIT_RETRY_AFTER_SECONDS = 300;

export function livekitRetryAfterSeconds(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.RECEPTIONIST_LIVEKIT_RETRY_AFTER_SECONDS?.trim();
  if (!raw) return DEFAULT_LIVEKIT_RETRY_AFTER_SECONDS;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 3600) return DEFAULT_LIVEKIT_RETRY_AFTER_SECONDS;
  return n;
}

/**
 * An answered agent leg shorter than this, ended while the caller was still on
 * the line, is an agent that could not speak and hung up, not a conversation.
 */
export const LIVEKIT_MIN_ANSWERED_SECONDS = 10;

const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?::\d{2,5})?$/i;
const E164 = /^\+[1-9]\d{7,14}$/;

/** Why the hand-off is unavailable, as a stable code (no values). */
export type LivekitSipProblem =
  | "missing_host"
  | "invalid_host"
  | "incomplete_credentials"
  | "invalid_transport";

export function livekitSipConfig(
  env: Record<string, string | undefined> = process.env,
): { ok: true; target: LivekitSipTarget } | { ok: false; problem: LivekitSipProblem } {
  const host = env.RECEPTIONIST_LIVEKIT_SIP_HOST?.trim();
  if (!host) return { ok: false, problem: "missing_host" };
  if (!HOST.test(host)) return { ok: false, problem: "invalid_host" };
  const username = env.RECEPTIONIST_LIVEKIT_SIP_USERNAME?.trim() || undefined;
  const password = env.RECEPTIONIST_LIVEKIT_SIP_PASSWORD?.trim() || undefined;
  if (Boolean(username) !== Boolean(password)) {
    return { ok: false, problem: "incomplete_credentials" };
  }
  const rawTransport = env.RECEPTIONIST_LIVEKIT_SIP_TRANSPORT?.trim().toLowerCase();
  let transport: LivekitSipTarget["transport"];
  if (rawTransport) {
    if (rawTransport !== "tls" && rawTransport !== "tcp" && rawTransport !== "udp") {
      return { ok: false, problem: "invalid_transport" };
    }
    transport = rawTransport;
  }
  const secure = ["1", "true", "yes"].includes(
    env.RECEPTIONIST_LIVEKIT_SIP_SECURE?.trim().toLowerCase() ?? "",
  );
  return {
    ok: true,
    target: { host, transport, username, password, ...(secure ? { secure } : {}) },
  };
}

export function livekitHandoffReady(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return livekitSipConfig(env).ok;
}

/**
 * The SIP URI for one call. The user part is the business number the caller
 * dialed, which is what the LiveKit inbound trunk and the agent's config
 * lookup (`sip.trunkPhoneNumber`) key on. Returns null for anything that is
 * not a plain E.164 number, so caller input can never shape the URI.
 */
export function livekitSipUri(
  calledE164: string,
  target: LivekitSipTarget,
): string | null {
  const number = calledE164.trim();
  if (!E164.test(number)) return null;
  const transport = target.transport ? `;transport=${target.transport}` : "";
  const secure = target.secure ? ";secure=true" : "";
  return `sip:${number}@${target.host}${transport}${secure}`;
}
