/**
 * What the voice receptionist may do for a subscription plan.
 *
 * Growth runs a limited receptionist: it answers, holds the conversation,
 * captures the caller's details, answers from approved business information
 * and sends the team a summary. Receptionist Plus adds booking on the call,
 * live transfer, emergency bridging and full transcripts.
 *
 * The split is enforced where a call is actually handled (the live config the
 * runtime answers with), not in the dashboard: a Growth owner who saved a
 * transfer number or switched phone booking on still gets the limited
 * receptionist on the line. The pricing page, the comparison table and the
 * dashboard all read the same entitlements (src/product/saas/entitlements.ts).
 */
import {
  orgHasFeature,
  soldPlanWith,
  type FeatureId,
  type PlanId,
} from "@/product/saas/entitlements";
import type { BusinessFeatureFlags } from "@/product/demo/types";
import { effectiveReceptionistMode } from "@/product/saas/plan-catalog";
import type { ProfileSettings } from "./profile";
import type { ReceptionistConfig } from "./types";

export type VoiceCapabilities = {
  /** The receptionist may answer calls at all. */
  voice: boolean;
  /** It may reserve a calendar time during the call. */
  phoneBooking: boolean;
  /** It may hand the live call to a person (named departments, owner, office). */
  transfer: boolean;
  /** It may bridge an emergency call to the on-call line. */
  emergencyRouting: boolean;
  /** Full call transcripts are kept and shown to the owner. */
  transcripts: boolean;
};

export function voiceCapabilitiesForPlan(plan: PlanId): VoiceCapabilities {
  return {
    voice: orgHasFeature(plan, "AI_RECEPTIONIST_VOICE"),
    phoneBooking: orgHasFeature(plan, "AI_PHONE_BOOKING"),
    transfer: orgHasFeature(plan, "AI_CALL_TRANSFER"),
    emergencyRouting: orgHasFeature(plan, "AI_EMERGENCY_ROUTING"),
    transcripts: orgHasFeature(plan, "AI_CALL_TRANSCRIPTS"),
  };
}

/**
 * What the receptionist may really do for one business: what its plan includes,
 * narrowed by the switches the owner set in Settings. A switch can only take a
 * capability away, never add one the plan does not include.
 *
 * - Receptionist off, or the "sms" mode chosen on a plan that offers it: the AI
 *   does not answer the phone (missed calls are followed up by text instead).
 * - Live call transfer off: the receptionist takes a message instead of transferring.
 */
export function voiceCapabilitiesForOrganization(org: {
  plan: PlanId;
  features?: Partial<BusinessFeatureFlags> | null;
}): VoiceCapabilities {
  const plan = voiceCapabilitiesForPlan(org.plan);
  const features = org.features ?? {};
  const answersByVoice =
    features.aiReceptionist !== false &&
    effectiveReceptionistMode(org.plan, features.receptionistMode) === "voice";
  return {
    ...plan,
    voice: plan.voice && answersByVoice,
    transfer: plan.transfer && features.callTransfer !== false,
  };
}

/** Plus-only parts of an owner's saved settings that this plan cannot use. */
export function unavailableVoiceSettings(plan: PlanId): string[] {
  const caps = voiceCapabilitiesForPlan(plan);
  const out: string[] = [];
  if (!caps.phoneBooking) out.push("phoneBooking");
  if (!caps.transfer) out.push("transfer");
  if (!caps.emergencyRouting) out.push("emergencyRouting");
  return out;
}

/**
 * The config the runtime answers with, trimmed to what the plan includes.
 * Without a transfer target the receptionist takes a message, and the
 * emergency path tells the caller to dial 9-1-1 and flags the call as urgent
 * (see `emergencyNoTransfer` in prompts.ts) instead of promising a transfer.
 */
export function applyVoicePlanLimits(
  config: ReceptionistConfig,
  caps: VoiceCapabilities,
): ReceptionistConfig {
  // Stated explicitly so the voice agent can refuse a transfer even when its own
  // environment knows a number for this line (AGENT_TRANSFER_NUMBERS).
  let next: ReceptionistConfig = { ...config, transferEntitled: caps.transfer };
  if (!caps.phoneBooking && next.phoneBooking) {
    next = { ...next, phoneBooking: false };
  }
  if (!caps.transfer) {
    next = {
      ...next,
      routing: [],
      fallbackTransferE164: undefined,
      backupTransferE164: undefined,
      additionalTransferE164s: undefined,
      // Ringing the contractor's own phone before the AI answers
      // (missed-calls-only) is not an AI transfer, so it survives; a legacy
      // human-first setup that relied on the transfer line does not.
      inboundStrategy: next.ringFirstE164 ? next.inboundStrategy : "ai_first",
      allowVoicemailOnly: true,
    };
  }
  if (!caps.voice) {
    next = { ...next, enabled: false };
  }
  if (!caps.emergencyRouting) {
    next = { ...next, emergencyTransferE164: undefined };
  }
  if (!caps.transcripts) {
    next = { ...next, transcriptsEnabled: false };
  }
  return next;
}

type LockedSettings = Pick<
  ProfileSettings,
  | "transferSettings"
  | "fallbackTransferE164"
  | "emergencyTransferE164"
  | "phoneSettings"
  | "routing"
  | "appointmentSettings"
>;

const number = (value: string | null | undefined) => (value ?? "").trim();

/** Every number the receptionist could ring, whichever field holds it. */
function transferNumbers(s: Partial<LockedSettings>): Set<string> {
  const numbers = [
    s.transferSettings?.primaryTransferE164,
    s.transferSettings?.secondaryTransferE164,
    ...(s.transferSettings?.additionalTransferE164s ?? []),
    s.fallbackTransferE164,
    s.phoneSettings?.humanTransferE164,
    s.phoneSettings?.backupTransferE164,
    ...(s.routing ?? []).map((r) => r.phoneE164),
  ]
    .map(number)
    .filter(Boolean);
  return new Set(numbers);
}

/**
 * The Professional features a settings save would switch on or reconfigure
 * although the plan does not include them. Empty means the save may go ahead.
 *
 * Only adding or changing is refused. The dashboard forms send every field
 * back, so what was saved before a downgrade must not block an unrelated save,
 * and switching off or clearing is always allowed. Numbers are compared as a
 * set because the two settings pages mirror the same line into different
 * fields. Values the plan cannot use are dropped from the live config anyway
 * (`applyVoicePlanLimits`); this check is what stops them being set at all.
 */
export function lockedVoiceSettingChanges(
  plan: PlanId,
  before: Partial<LockedSettings>,
  after: Partial<LockedSettings>,
): FeatureId[] {
  const caps = voiceCapabilitiesForPlan(plan);
  const out: FeatureId[] = [];
  if (
    !caps.phoneBooking &&
    after.appointmentSettings?.phoneBooking === true &&
    before.appointmentSettings?.phoneBooking !== true
  ) {
    out.push("AI_PHONE_BOOKING");
  }
  if (!caps.transfer) {
    const kept = transferNumbers(before);
    if ([...transferNumbers(after)].some((value) => !kept.has(value))) {
      out.push("AI_CALL_TRANSFER");
    }
  }
  const emergency = number(after.emergencyTransferE164);
  if (
    !caps.emergencyRouting &&
    emergency !== "" &&
    emergency !== number(before.emergencyTransferE164)
  ) {
    out.push("AI_EMERGENCY_ROUTING");
  }
  return out;
}

/** The 403 body a refused save answers with (same shape everywhere). */
export function lockedVoiceSettingsBody(features: FeatureId[]) {
  return {
    error: "This setting is not included in your plan.",
    code: "plan_upgrade_required",
    feature: features[0],
    features,
    upgrade: soldPlanWith(features[0]),
  };
}
