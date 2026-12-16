import type { FeatureId } from "@/product/saas/entitlements";
import type {
  CapabilityId,
  CapabilityStatus,
  IntakeModel,
  Localized,
} from "./types";

export type CapabilityDefinition = {
  id: CapabilityId;
  /** Status at its best, for the industries it fits. */
  status: CapabilityStatus;
  /** The entitlement that gates it, when there is one. Tests check it against the plan table. */
  feature?: FeatureId;
  /** Lowest sold plan that includes it, when it is plan-bound. */
  plan?: "essential" | "professional";
  /**
   * The intake models it works for at `status`. For any other model the best
   * an industry may claim is "request-only" (or "unavailable" when the base
   * status already is).
   */
  fitsIntake?: readonly IntakeModel[];
  /** Files that prove the claim (relative to the repository root). */
  evidence: readonly string[];
  /** Why the status is what it is, for the readiness matrix. */
  note: string;
  label: Localized;
};

/**
 * What TradeCatch can claim on an industry page, verified against the code on
 * 2026-12-16. Statuses follow the sold plans (Essential, Professional) and the
 * launch switches: tests/unit/industry-registry.test.ts fails if a "supported"
 * capability's feature is not runnable on a sold plan, or if an "unavailable"
 * one became runnable (then the catalogue should be revisited).
 */
export const CAPABILITY_CATALOGUE: Record<CapabilityId, CapabilityDefinition> = {
  bilingualAnswering: {
    id: "bilingualAnswering",
    status: "supported",
    feature: "AI_RECEPTIONIST_VOICE",
    plan: "essential",
    evidence: [
      "agents/receptionist/language.py",
      "agents/receptionist/language_listener.py",
      "agents/receptionist/agent.py",
    ],
    note: "The voice agent answers in French or English and follows the caller's language (set_language tool).",
    label: { en: "Answers in French or English", fr: "Répond en français ou en anglais" },
  },
  requestIntake: {
    id: "requestIntake",
    status: "supported",
    feature: "AI_RECEPTIONIST_VOICE",
    plan: "essential",
    fitsIntake: ["service-address"],
    evidence: [
      "agents/receptionist/agent.py",
      "src/product/receptionist/agent-config.ts",
      "agents/receptionist/address.py",
    ],
    note: "record_details saves name, callback number, the problem and the street address of the work. The intake rules ask every caller for that address and describe the problem 'for a technician', so it fits only businesses that go to the customer.",
    label: { en: "Takes the details of each request", fr: "Prend les détails de chaque demande" },
  },
  urgencyFlag: {
    id: "urgencyFlag",
    status: "supported",
    feature: "AI_RECEPTIONIST_VOICE",
    plan: "essential",
    evidence: ["agents/receptionist/urgency.py", "agents/receptionist/agent.py"],
    note: "record_details stores urgent / not_urgent from what the caller said, and an emergency flag for danger.",
    label: { en: "Flags urgent requests", fr: "Signale les demandes urgentes" },
  },
  missedCallTextBack: {
    id: "missedCallTextBack",
    status: "supported",
    feature: "MISSED_CALL_RECOVERY",
    plan: "essential",
    evidence: [
      "src/product/missed-call/engine.ts",
      "src/product/sms-automation/templates.ts",
    ],
    note: "A missed call gets a text within minutes (missed_call_recovery automation), with the owner's approved questions.",
    label: { en: "Texts back missed callers", fr: "Texte les appels manqués" },
  },
  ownerAlerts: {
    id: "ownerAlerts",
    status: "supported",
    feature: "BUSINESS_NOTIFICATIONS",
    plan: "essential",
    evidence: [
      "src/product/notifications/service.ts",
      "src/product/receptionist/owner-call-alert.ts",
    ],
    note: "The owner is alerted after each handled call, with the summary.",
    label: { en: "Alerts the owner", fr: "Alerte le propriétaire" },
  },
  callHistory: {
    id: "callHistory",
    status: "supported",
    feature: "AI_CALL_TRANSCRIPTS",
    plan: "essential",
    evidence: [
      "src/product/receptionist/call-history.ts",
      "agents/receptionist/call_record.py",
    ],
    note: "Every call is listed in the dashboard with its summary and details.",
    label: { en: "Call history in the dashboard", fr: "Historique des appels au tableau de bord" },
  },
  textBusinessInfo: {
    id: "textBusinessInfo",
    status: "supported",
    feature: "AI_RECEPTIONIST_VOICE",
    plan: "essential",
    evidence: ["agents/receptionist/agent.py"],
    note: "text_caller('business_info') texts the business's address, phone and hours when the caller asks, if a texting number is set up.",
    label: { en: "Texts your address and hours on request", fr: "Texte votre adresse et vos heures sur demande" },
  },
  appointmentRequests: {
    id: "appointmentRequests",
    status: "supported",
    feature: "AI_RECEPTIONIST_VOICE",
    plan: "essential",
    fitsIntake: ["service-address"],
    evidence: [
      "src/product/receptionist/agent-config.ts",
      "agents/receptionist/agent.py",
    ],
    note: "Essential saves the caller's preferred day and time (preferred_time) and says the team will confirm. It is part of the same address-first intake.",
    label: { en: "Records the preferred time", fr: "Note le moment souhaité" },
  },
  phoneBooking: {
    id: "phoneBooking",
    status: "supported",
    feature: "AI_PHONE_BOOKING",
    plan: "professional",
    fitsIntake: ["service-address"],
    evidence: [
      "agents/receptionist/agent.py",
      "src/product/scheduling/service.ts",
      "src/product/saas/entitlements.ts",
    ],
    note: "Professional: check_availability + book_appointment book during the call. book_appointment refuses to book without a confirmed service address. Switched on per business after testing with its calendar (schedulingVerified in src/lib/launch-flags.ts).",
    label: { en: "Books the appointment during the call", fr: "Prend le rendez-vous pendant l’appel" },
  },
  appointmentReminders: {
    id: "appointmentReminders",
    status: "supported",
    feature: "APPOINTMENT_BOOKING",
    plan: "professional",
    fitsIntake: ["service-address"],
    evidence: ["src/product/sms-automation/templates.ts", "src/product/scheduling/service.ts"],
    note: "Professional: appointment_reminder texts for booked appointments; depends on phone booking.",
    label: { en: "Appointment reminders", fr: "Rappels de rendez-vous" },
  },
  quoteFollowUp: {
    id: "quoteFollowUp",
    status: "supported",
    feature: "QUOTE_FOLLOW_UP",
    plan: "essential",
    evidence: [
      "src/product/sms-automation/templates.ts",
      "src/app/[locale]/app/automations",
    ],
    note: "quote_followup texts after 1 and 5 days, stopping when the quote is accepted or refused.",
    label: { en: "Follows up on quotes", fr: "Relance les soumissions" },
  },
  liveTransfer: {
    id: "liveTransfer",
    status: "unavailable",
    feature: "AI_CALL_TRANSFER",
    evidence: ["src/lib/launch-flags.ts", "src/product/saas/entitlements.ts"],
    note: "Withheld from every plan until the callTransfer launch switch is on.",
    label: { en: "Live call transfer", fr: "Transfert d’appel en direct" },
  },
  reviewRequests: {
    id: "reviewRequests",
    status: "unavailable",
    feature: "REVIEW_AUTOMATION",
    evidence: ["src/product/saas/entitlements.ts"],
    note: "REVIEW_AUTOMATION belongs only to a retired plan; no sold plan includes it.",
    label: { en: "Review requests", fr: "Demandes d’avis" },
  },
  renewalCampaigns: {
    id: "renewalCampaigns",
    status: "unavailable",
    feature: "CONTRACT_RENEWAL_AUTOMATION",
    evidence: ["src/lib/launch-flags.ts", "src/product/saas/entitlements.ts"],
    note: "Contract renewal and reactivation campaigns are withheld by the bulkCampaigns launch switch.",
    label: { en: "Renewal campaigns", fr: "Campagnes de renouvellement" },
  },
  industryIntakeFields: {
    id: "industryIntakeFields",
    status: "unavailable",
    evidence: ["agents/receptionist/agent.py"],
    note: "record_details has fixed fields (service address, service, reason, preferred time). There is no listing reference, vehicle or stylist field. Industry-specific intake (skill 46) is not built.",
    label: { en: "Industry-specific intake questions", fr: "Questions d’accueil propres au secteur" },
  },
};

export const CAPABILITY_IDS = Object.keys(CAPABILITY_CATALOGUE) as CapabilityId[];

const RANK: Record<CapabilityStatus, number> = {
  unavailable: 0,
  "request-only": 1,
  supported: 2,
};

/** The best status an industry with this intake model may claim for a capability. */
export function maxStatusFor(
  capability: CapabilityId,
  intake: IntakeModel,
): CapabilityStatus {
  const def = CAPABILITY_CATALOGUE[capability];
  if (def.status !== "supported") return def.status;
  if (def.fitsIntake && !def.fitsIntake.includes(intake)) return "request-only";
  return "supported";
}

export function statusAtMost(
  claimed: CapabilityStatus,
  ceiling: CapabilityStatus,
): boolean {
  return RANK[claimed] <= RANK[ceiling];
}
