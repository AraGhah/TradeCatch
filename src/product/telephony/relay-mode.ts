/**
 * When a call is answered on Twilio ConversationRelay (streaming speech,
 * ElevenLabs voices, the caller can interrupt) instead of the classic
 * <Gather>/Polly voice. Pure and import-free so both the receptionist engine
 * (which shapes the opening) and the voice webhook (which renders the TwiML)
 * decide it the same way, without a cycle through conversation-relay.ts.
 */

import type { ReceptionistConfig } from "@/product/receptionist/types";

/**
 * `off`: never. `opt_in`: businesses whose voice engine is
 * `conversation_relay`, and the backup of LiveKit businesses. `all`: also
 * every business on the default `gather` engine.
 */
export type RelayMode = "off" | "opt_in" | "all";

export function relayModeFromEnv(
  env: Record<string, string | undefined> = process.env,
): RelayMode {
  const value = env.CONVERSATION_RELAY_MODE?.trim().toLowerCase();
  return value === "opt_in" || value === "all" ? value : "off";
}

/** The business's first voice is the relay (LiveKit businesses keep LiveKit). */
export function usesConversationRelay(
  engine: ReceptionistConfig["voiceEngine"] | undefined,
  mode: RelayMode,
): boolean {
  if (mode === "off") return false;
  if (engine === "conversation_relay") return true;
  return mode === "all" && (engine ?? "gather") === "gather";
}

/**
 * Who answers a given leg of the call:
 * - `first`: the call's opening, when no LiveKit agent is involved;
 * - `backup`: a LiveKit business whose agent did not pick up. With the relay
 *   on, the caller gets a streaming, interruptible voice close to the agent's
 *   rather than the keypad menu and Polly voice.
 */
export type RelayLeg = "first" | "backup";

export function relayAnswers(
  config: Pick<ReceptionistConfig, "voiceEngine">,
  leg: RelayLeg,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const mode = relayModeFromEnv(env);
  if (leg === "backup") return mode !== "off" && config.voiceEngine === "livekit";
  return usesConversationRelay(config.voiceEngine, mode);
}

/**
 * The relay hears the caller's language (Deepgram nova-3 "multi") instead of
 * asking for a key, like the LiveKit agent. Off by default: Twilio documents
 * multi mode but not which languages it covers, so it is switched on after a
 * staging call in French and in English. If Twilio refuses the setting, the
 * call carries on in the classic voice (relay-ended fallback).
 */
export function relayDetectsLanguage(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return ["1", "true", "yes"].includes(
    env.CONVERSATION_RELAY_LANGUAGE_DETECTION?.trim().toLowerCase() ?? "",
  );
}
