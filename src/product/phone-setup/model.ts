/**
 * Phone setup: how a business wants to receive its calls.
 *
 * Two facts are kept apart:
 * - the REQUEST (this module): what the customer chose, possibly half filled in;
 * - the LIVE line (telephony/phone-settings): what callers really get.
 *
 * Both plans have both connection methods. Which answering modes a plan may
 * choose comes from its entitlements (receptionist/plan-limits.ts): the view
 * lists them for the form, and the service refuses any other.
 *
 * Every status here is derived from facts (a number exists, its routing was
 * read, a test call arrived). None is ever typed in or set by a form.
 */

import { z } from "zod";
import {
  CANADIAN_AREA_CODES,
  isCanadianE164,
  normalizeContactE164,
} from "@/product/telephony/phone-settings";
import {
  currentVerification,
  evaluateAiCallHandling,
  routingMethodOf,
  type AiCallHandlingState,
  type NumberRouting,
} from "@/product/telephony/ai-call-handling";
import { AI_CALL_MODES, aiScheduleSchema } from "@/product/telephony/coverage";
import { selectableAnsweringModes } from "@/product/receptionist/plan-limits";
import type {
  AiCallMode,
  AiSchedule,
  AiCallSetupIssue,
  CallRoutingMethod,
  PhoneSettings,
} from "@/product/telephony/types";
import { soldPlanWith, type PlanId, type PublicPlanId } from "@/product/saas/entitlements";
import { CARRIERS, DEVICES, forwardingInstructions, forwardingKind, type ForwardingInstructions } from "./carriers";

export const VOICEMAIL_STATES = ["carrier", "none", "unknown"] as const;

const canadianPhone = z
  .string()
  .trim()
  .max(32)
  .transform((value, ctx) => {
    const e164 = normalizeContactE164(value);
    if (!e164 || !isCanadianE164(e164)) {
      ctx.addIssue({ code: "custom", message: "invalid_phone" });
      return z.NEVER;
    }
    return e164;
  });

/** Every field is optional, so a half-finished setup can be saved and resumed. */
export const phoneSetupRequestSchema = z
  .object({
    method: z.enum(["tradecatch_number", "carrier_forwarding"]).optional(),
    mode: z.enum(AI_CALL_MODES).optional(),
    /** The rules of a custom schedule. */
    aiSchedule: aiScheduleSchema.optional(),
    /** How long the business's phone rings before the receptionist takes over. */
    ringTimeoutSeconds: z.number().int().min(10).max(40).optional(),
    preferredCity: z.string().trim().max(80).optional(),
    preferredAreaCode: z
      .string()
      .trim()
      .refine((v) => CANADIAN_AREA_CODES.has(v), "invalid_area_code")
      .optional(),
    contractorPhoneE164: canadianPhone.optional(),
    existingNumberE164: canadianPhone.optional(),
    carrier: z.enum(CARRIERS).optional(),
    device: z.enum(DEVICES).optional(),
    usedForPersonal: z.boolean().optional(),
    voicemail: z.enum(VOICEMAIL_STATES).optional(),
    /** The customer switched their old forwarding off (needed to avoid a loop). */
    forwardingOff: z.boolean().optional(),
  })
  .strict();

export type PhoneSetupRequest = z.infer<typeof phoneSetupRequestSchema>;

export type ProvisionState = "idle" | "purchasing" | "purchased" | "uncertain";

export type PhoneSetupRecord = {
  organizationId: string;
  request: PhoneSetupRequest;
  requestStatus: "draft" | "submitted" | "applied";
  submittedAt: string | null;
  applied: PhoneSetupRequest | null;
  appliedAt: string | null;
  /** The live phone settings before the last apply, so it can be undone. */
  previousPhone: unknown;
  forwardingConfirmedAt: string | null;
  provisionState: ProvisionState;
  provisionAt: string | null;
  provisionBy: string | null;
  version: number;
  updatedAt: string | null;
  updatedBy: string | null;
};

export function emptyPhoneSetup(organizationId: string): PhoneSetupRecord {
  return {
    organizationId,
    request: {},
    requestStatus: "draft",
    submittedAt: null,
    applied: null,
    appliedAt: null,
    previousPhone: null,
    forwardingConfirmedAt: null,
    provisionState: "idle",
    provisionAt: null,
    provisionBy: null,
    version: 0,
    updatedAt: null,
    updatedBy: null,
  };
}

export type SetupIssue = { field: string; code: string };

/** What is still missing before a setup can be submitted. */
export function submitIssues(
  request: PhoneSetupRequest,
  context: { tradecatchNumberE164?: string; notifyEmail?: string },
): SetupIssue[] {
  const issues: SetupIssue[] = [];
  const need = (field: keyof PhoneSetupRequest) => {
    if (request[field] === undefined || request[field] === "") {
      issues.push({ field, code: "required" });
    }
  };
  const own = context.tradecatchNumberE164;
  need("method");
  need("mode");
  if (request.mode === "custom_schedule") need("aiSchedule");
  if (request.method === "tradecatch_number") {
    if (!request.preferredAreaCode && !request.preferredCity) need("preferredAreaCode");
    need("contractorPhoneE164");
    if (own && request.contractorPhoneE164 === own) {
      issues.push({ field: "contractorPhoneE164", code: "loop_tradecatch_number" });
    }
  }
  if (request.method === "carrier_forwarding") {
    need("existingNumberE164");
    need("carrier");
    need("device");
    need("usedForPersonal");
    if (own && request.existingNumberE164 === own) {
      issues.push({ field: "existingNumberE164", code: "loop_tradecatch_number" });
    }
  }
  if (!context.notifyEmail) issues.push({ field: "notifyEmail", code: "required" });
  return issues;
}

/**
 * Moving from forwarding to "my phone rings first" on the same phone: while the
 * old forwarding is on, ringing that phone would send the call straight back.
 */
export function mustTurnForwardingOff(live: PhoneSettings, request: PhoneSetupRequest): boolean {
  return (
    request.method === "tradecatch_number" &&
    request.mode !== "ai_answers_all" &&
    routingMethodOf(live) === "carrier_forwarding" &&
    Boolean(live.businessPhoneE164) &&
    live.businessPhoneE164 === request.contractorPhoneE164 &&
    request.forwardingOff !== true
  );
}

export const DEDICATED_STAGES = [
  "setup_pending",
  "number_assigned",
  "routing_configured",
  "verification_required",
  "active",
] as const;
export const FORWARDING_STAGES = [
  "awaiting_configuration",
  "carrier_action_required",
  "awaiting_test_call",
  "verified",
  "active",
] as const;
export type ConnectionStage =
  | (typeof DEDICATED_STAGES)[number]
  | (typeof FORWARDING_STAGES)[number];

/** Can callers really get this mode on this line? */
export type ModeSupport =
  | "available"
  /** The number's routing has not been read yet. */
  | "pending"
  /** The number goes straight to the receptionist: the phone cannot ring first. */
  | "unavailable"
  /** With forwarding, the carrier decides which calls arrive. */
  | "carrier";

export function modeSupport(input: {
  method: CallRoutingMethod;
  mode: AiCallMode;
  routing: NumberRouting;
}): ModeSupport {
  if (input.method === "carrier_forwarding") return "carrier";
  if (input.mode === "ai_answers_all" || input.routing === "webhook") return "available";
  return input.routing === "unknown" ? "pending" : "unavailable";
}

export function connectionStage(input: {
  method: CallRoutingMethod;
  mode: AiCallMode;
  /** These choices are the ones on the live line. */
  applied: boolean;
  activated: boolean;
  tradecatchNumberE164?: string;
  existingNumberE164?: string;
  routing: NumberRouting;
  live: AiCallHandlingState;
  phone: PhoneSettings;
  forwardingConfirmedAt: string | null;
}): ConnectionStage {
  const { applied, phone } = input;
  if (applied && input.live.status === "verified") return "active";
  if (input.method === "carrier_forwarding") {
    // Forwarding to a line that does not answer yet would lose calls.
    if (!applied || !input.activated || !input.tradecatchNumberE164 || !input.existingNumberE164) {
      return "awaiting_configuration";
    }
    if (currentVerification(phone, input.mode, input.method)) return "verified";
    // A later change of mode needs other codes, so an older "done" no longer counts.
    const confirmed =
      input.forwardingConfirmedAt !== null &&
      (!phone.modeUpdatedAt || input.forwardingConfirmedAt >= phone.modeUpdatedAt);
    return confirmed ? "awaiting_test_call" : "carrier_action_required";
  }
  if (!input.tradecatchNumberE164) return "setup_pending";
  const routed = input.routing === "webhook" || input.routing === "sip_trunk";
  if (!routed || modeSupport(input) !== "available") return "number_assigned";
  return applied && input.activated ? "verification_required" : "routing_configured";
}

export type OutstandingAction =
  | "complete_form"
  | "assign_number"
  | "review_purchase"
  | "check_routing"
  | "fix_routing"
  | "enable_ring_first"
  | "turn_off_forwarding"
  | "apply_setup"
  | "activate_receptionist"
  | "resume_receptionist"
  | "forward_at_carrier"
  | "place_test_call";

export type PhoneSetupView = {
  version: number;
  requestStatus: "none" | PhoneSetupRecord["requestStatus"];
  request: PhoneSetupRequest;
  /** A submitted setup is waiting while another one is still answering calls. */
  changePending: boolean;
  activated: boolean;
  current: {
    /** Null until the business has chosen, or already runs on, a method. */
    method: CallRoutingMethod | null;
    mode: AiCallMode;
    tradecatchNumberE164: string | null;
    existingNumberE164: string | null;
    contractorPhoneE164: string | null;
    aiSchedule: AiSchedule | null;
    ringTimeoutSeconds: number;
    carrier: PhoneSetupRequest["carrier"] | null;
    device: PhoneSetupRequest["device"] | null;
  };
  stage: ConnectionStage | null;
  /** The stage of the setup that is waiting, when changePending. */
  pendingStage: ConnectionStage | null;
  modeSupport: ModeSupport;
  numberRouting: NumberRouting;
  outstanding: OutstandingAction[];
  /** Why a pending setup cannot be switched on yet. */
  blockers: string[];
  lastVerifiedAt: string | null;
  forwardingConfirmedAt: string | null;
  instructions: ForwardingInstructions | null;
  canRestore: boolean;
  provisionState: ProvisionState;
  notifyEmail: string | null;
  language: "en" | "fr";
  canEdit: boolean;
  /** The answering modes this plan may choose. */
  allowedModes: AiCallMode[];
  /** The sold plan that has the other modes, when this one does not. */
  upgradePlan: PublicPlanId | null;
};

export type PhoneSetupViewInput = {
  record: PhoneSetupRecord;
  phone: PhoneSettings;
  plan: PlanId | undefined;
  activated: boolean;
  tradecatchNumberE164?: string;
  livekitHandoffReady: boolean;
  /** Blocking issues of the submitted setup, from the service. */
  blockers?: string[];
  notifyEmail?: string;
  language: "en" | "fr";
  canEdit: boolean;
};

const BLOCKING_TO_ACTION: Partial<Record<AiCallSetupIssue, OutstandingAction>> = {
  number_not_routed_to_tradecatch: "fix_routing",
  number_routed_to_sip_trunk: "enable_ring_first",
  receptionist_paused: "resume_receptionist",
};

export function buildPhoneSetupView(input: PhoneSetupViewInput): PhoneSetupView {
  const { record, phone } = input;
  const number = input.tradecatchNumberE164;
  const routing = phone.numberRoutingCheck?.result ?? "unknown";
  const live = evaluateAiCallHandling({
    plan: input.plan,
    activated: input.activated,
    tradecatchNumberE164: number,
    phone,
    numberRouting: routing,
    livekitHandoffReady: input.livekitHandoffReady,
  });
  const submitted = record.requestStatus === "submitted";
  // A line that already answers calls has a method even if nobody used this form.
  const known = record.appliedAt !== null || input.activated || Boolean(phone.routingMethod);
  const method = known ? routingMethodOf(phone) : null;
  const applied = record.applied ?? {};
  const common = {
    activated: input.activated,
    tradecatchNumberE164: number,
    routing,
    live,
    phone,
    forwardingConfirmedAt: record.forwardingConfirmedAt,
  };
  const stage = method
    ? connectionStage({
        ...common,
        method,
        mode: live.requestedMode,
        applied: true,
        existingNumberE164: phone.businessPhoneE164,
      })
    : null;
  const pending = submitted && record.request.method && record.request.mode ? record.request : null;
  const pendingStage = pending
    ? connectionStage({
        ...common,
        method: pending.method!,
        mode: pending.mode!,
        applied: false,
        existingNumberE164: pending.existingNumberE164,
      })
    : null;
  const targetMethod = pending?.method ?? method;
  const targetMode = pending?.mode ?? live.requestedMode;

  const outstanding: OutstandingAction[] = [];
  const add = (action: OutstandingAction) => {
    if (!outstanding.includes(action)) outstanding.push(action);
  };
  if (!targetMethod || (record.requestStatus === "draft" && record.version > 0)) {
    add("complete_form");
  }
  if (record.provisionState === "uncertain") add("review_purchase");
  if (targetMethod) {
    if (!number) add("assign_number");
    else if (stage !== "active" && routing === "unknown") add("check_routing");
    for (const issue of live.issues) {
      const action = BLOCKING_TO_ACTION[issue];
      // "Phone rings first" only matters if it is still what the customer wants.
      if (action && !(action === "enable_ring_first" && pending && targetMode === "ai_answers_all")) {
        add(action);
      }
    }
    if (pending) {
      if (
        number &&
        modeSupport({ method: targetMethod, mode: targetMode, routing }) === "unavailable"
      ) {
        add("enable_ring_first");
      }
      if (mustTurnForwardingOff(phone, pending)) add("turn_off_forwarding");
      add("apply_setup");
    }
    if (number && !input.activated) add("activate_receptionist");
    if (!pending && stage === "carrier_action_required") add("forward_at_carrier");
    if (
      !pending &&
      input.activated &&
      live.issues.length === 0 &&
      (stage === "verification_required" ||
        stage === "awaiting_test_call" ||
        stage === "number_assigned")
    ) {
      add("place_test_call");
    }
  }

  const guideFor = pending ?? { ...applied, method: method ?? undefined, mode: live.requestedMode };
  const instructions =
    guideFor.method === "carrier_forwarding" && guideFor.mode
      ? forwardingInstructions({
          carrier: guideFor.carrier ?? "other",
          device: guideFor.device ?? "other",
          mode: forwardingKind(guideFor.mode),
          tradecatchNumberE164: (input.activated && number) || null,
        })
      : null;

  const allowedModes = input.plan ? selectableAnsweringModes(input.plan) : [];

  return {
    version: record.version,
    requestStatus: record.version === 0 ? "none" : record.requestStatus,
    request: record.request,
    changePending: Boolean(pending) && input.activated,
    activated: input.activated,
    current: {
      method,
      mode: live.requestedMode,
      tradecatchNumberE164: number ?? null,
      existingNumberE164: phone.businessPhoneE164 ?? null,
      contractorPhoneE164: phone.contractorPhoneE164 ?? null,
      aiSchedule: phone.aiSchedule ?? null,
      ringTimeoutSeconds: Math.min(phone.humanRingTimeoutSeconds, 40),
      carrier: applied.carrier ?? null,
      device: applied.device ?? null,
    },
    stage,
    pendingStage,
    modeSupport: targetMethod
      ? modeSupport({ method: targetMethod, mode: targetMode, routing })
      : "available",
    numberRouting: routing,
    outstanding,
    blockers: pending ? (input.blockers ?? []) : [],
    lastVerifiedAt: phone.routingVerification?.verifiedAt ?? null,
    forwardingConfirmedAt: record.forwardingConfirmedAt,
    instructions,
    canRestore: Boolean(record.previousPhone) && record.requestStatus === "applied",
    provisionState: record.provisionState,
    notifyEmail: input.notifyEmail ?? null,
    language: input.language,
    canEdit: input.canEdit,
    allowedModes,
    upgradePlan:
      allowedModes.length === AI_CALL_MODES.length ? null : soldPlanWith("AI_CUSTOM_SCHEDULES"),
  };
}
