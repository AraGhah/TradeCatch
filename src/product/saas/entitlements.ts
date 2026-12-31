/**
 * Central plan entitlements — enforce on the backend; UI only mirrors this.
 * Do not scatter `if (plan === "growth")` through random components.
 *
 * Launch offering (November 2026): two plans, Essential and Professional.
 * The three earlier plans (starter, growth, receptionist) are LEGACY ids. They
 * stay valid so existing organizations, Stripe subscriptions and database rows
 * keep working exactly as sold; nothing migrates a legacy customer to a new
 * plan, and nothing sells a legacy plan on the public site.
 */
import { launchFlagEnabled, type LaunchFlag } from "@/lib/launch-flags";
import { planDisplayName } from "@/lib/plan-names";

/** The plans sold on the public site, cheapest first. */
export const PUBLIC_PLAN_IDS = ["essential", "professional"] as const;
/** Plans that existing customers may still be on. Never sold to anyone new. */
export const LEGACY_PLAN_IDS = ["starter", "growth", "receptionist"] as const;

export const PLAN_IDS = [...PUBLIC_PLAN_IDS, ...LEGACY_PLAN_IDS] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export type PublicPlanId = (typeof PUBLIC_PLAN_IDS)[number];
export type LegacyPlanId = (typeof LEGACY_PLAN_IDS)[number];

export function isPublicPlanId(value: unknown): value is PublicPlanId {
  return (
    typeof value === "string" &&
    (PUBLIC_PLAN_IDS as readonly string[]).includes(value)
  );
}

export function isLegacyPlanId(value: unknown): value is LegacyPlanId {
  return (
    typeof value === "string" &&
    (LEGACY_PLAN_IDS as readonly string[]).includes(value)
  );
}

/**
 * Customer-facing plan name for every internal id. The ids themselves never
 * change (existing Stripe price mappings and database rows depend on them, see
 * plan-tiers.sql), but customers only ever see "Essential" or "Professional":
 * a legacy id is shown under the public plan it maps to. The names and that
 * mapping are defined once, in src/lib/plan-names.ts.
 */
export const PLAN_DISPLAY_NAMES: Record<PlanId, string> = Object.fromEntries(
  PLAN_IDS.map((id) => [id, planDisplayName(id)]),
) as Record<PlanId, string>;

export const FEATURE_IDS = [
  "MISSED_CALL_RECOVERY",
  "WEBSITE_LEAD_CAPTURE",
  "QUOTE_FOLLOW_UP",
  "HUMAN_TAKEOVER",
  "BUSINESS_NOTIFICATIONS",
  "BASIC_ANALYTICS",
  "APPOINTMENT_BOOKING",
  "ADVANCED_PIPELINE",
  "REVENUE_ATTRIBUTION",
  "REVIEW_AUTOMATION",
  "ADVANCED_ANALYTICS",
  "EMAIL_AUTOMATION",
  "AI_RECEPTIONIST_VOICE",
  "AI_MISSED_CALL_ANSWERING",
  "AI_AFTER_HOURS_ANSWERING",
  "AI_IMMEDIATE_ANSWERING",
  "AI_CUSTOM_SCHEDULES",
  "AI_PHONE_BOOKING",
  "AI_CALL_TRANSFER",
  "AI_EMERGENCY_ROUTING",
  "AI_CALL_TRANSCRIPTS",
  "AI_CUSTOM_VOICE",
  "CRM_INTEGRATION_LIMITED",
  "CRM_INTEGRATION_ADVANCED",
  "ADVANCED_CALL_ROUTING",
  "MULTI_CREW_CALENDARS",
  "CUSTOMER_REACTIVATION",
  "CONTRACT_RENEWAL_AUTOMATION",
  "ADVANCED_REVENUE_ANALYTICS",
  "ADVANCED_AUTOMATION_WORKFLOWS",
] as const;

export type FeatureId = (typeof FEATURE_IDS)[number];

const STARTER_FEATURES = [
  "MISSED_CALL_RECOVERY",
  "WEBSITE_LEAD_CAPTURE",
  "QUOTE_FOLLOW_UP",
  "HUMAN_TAKEOVER",
  "BUSINESS_NOTIFICATIONS",
  "BASIC_ANALYTICS",
] as const satisfies readonly FeatureId[];

const GROWTH_EXTRA = [
  "APPOINTMENT_BOOKING",
  "ADVANCED_PIPELINE",
  "REVENUE_ATTRIBUTION",
  "REVIEW_AUTOMATION",
  "ADVANCED_ANALYTICS",
  "EMAIL_AUTOMATION",
  // Growth's limited AI receptionist: it answers the phone in French or
  // English, holds a natural conversation, captures who is calling and what
  // they need, answers from the business's approved information, and sends
  // the team a summary. It does NOT book into the calendar by phone, transfer
  // a live call, bridge emergencies or keep full transcripts — those are the
  // Receptionist Plus features below, and the receptionist runtime enforces
  // the split (see src/product/receptionist/plan-limits.ts).
  "AI_RECEPTIONIST_VOICE",
  // Sold before answering modes were split by plan: legacy customers keep
  // every way of answering they already had.
  "AI_MISSED_CALL_ANSWERING",
  "AI_AFTER_HOURS_ANSWERING",
  "AI_IMMEDIATE_ANSWERING",
  "AI_CUSTOM_SCHEDULES",
  "CRM_INTEGRATION_LIMITED",
] as const satisfies readonly FeatureId[];

// Receptionist Plus is a superset of Growth: the complete voice receptionist
// (books the appointment on the call, transfers the call to a person, bridges
// emergencies, keeps full transcripts), plus the advanced business-automation
// tier described in the pricing matrix (routing, multi-crew calendars,
// advanced CRM sync, reactivation/renewal campaigns, revenue analytics).
const RECEPTIONIST_EXTRA = [
  "AI_PHONE_BOOKING",
  "AI_CALL_TRANSFER",
  "AI_EMERGENCY_ROUTING",
  "AI_CALL_TRANSCRIPTS",
  // Custom Voice Cloning: the receptionist answers in the owner's own
  // voice. Receptionist Plus ONLY; every endpoint that records, previews or
  // activates a voice re-checks this entitlement on the server, and the live
  // call path re-checks it before it hands a cloned voice to the agent.
  "AI_CUSTOM_VOICE",
  "CRM_INTEGRATION_ADVANCED",
  "ADVANCED_CALL_ROUTING",
  "MULTI_CREW_CALENDARS",
  "CUSTOMER_REACTIVATION",
  "CONTRACT_RENEWAL_AUTOMATION",
  "ADVANCED_REVENUE_ANALYTICS",
  "ADVANCED_AUTOMATION_WORKFLOWS",
] as const satisfies readonly FeatureId[];

/**
 * ESSENTIAL: the backup receptionist. The business answers its own calls; the
 * AI takes the ones it misses, and every call outside business hours. It never
 * answers first while the business is open (AI_IMMEDIATE_ANSWERING), and the
 * answering times follow the business hours (AI_CUSTOM_SCHEDULES is
 * Professional).
 *
 * The complete answering receptionist (no artificially reduced quality) plus
 * the customer dashboard. It collects appointment REQUESTS but has no booking
 * system, so it never promises a confirmed time (AI_PHONE_BOOKING and
 * APPOINTMENT_BOOKING are Professional).
 */
const ESSENTIAL_FEATURES = [
  ...STARTER_FEATURES,
  "AI_RECEPTIONIST_VOICE",
  "AI_MISSED_CALL_ANSWERING",
  "AI_AFTER_HOURS_ANSWERING",
  "AI_CALL_TRANSCRIPTS",
] as const satisfies readonly FeatureId[];

/**
 * PROFESSIONAL: the full-time receptionist. Everything in Essential, plus the
 * choice of when the AI answers (every call, or any schedule), appointments and
 * live transfer.
 * The receptionist checks availability and books during the call, and the
 * dashboard gets the calendar, reminders and appointment history. It can also
 * hand a live call to the business's own transfer number (and an emergency to
 * the on-call line); both stay withheld until the `callTransfer` launch flag
 * is on (LAUNCH_GATED_FEATURES below), so granting them here changes nothing
 * until the operator switches transfer on.
 */
const PROFESSIONAL_EXTRA = [
  "AI_IMMEDIATE_ANSWERING",
  "AI_CUSTOM_SCHEDULES",
  "APPOINTMENT_BOOKING",
  "AI_PHONE_BOOKING",
  "AI_CALL_TRANSFER",
  "AI_EMERGENCY_ROUTING",
] as const satisfies readonly FeatureId[];

/**
 * What each plan is SOLD with. This is the grant table; whether a granted
 * feature can actually run today also depends on the launch switches below.
 */
export const PLAN_FEATURES: Record<PlanId, readonly FeatureId[]> = {
  essential: ESSENTIAL_FEATURES,
  professional: [...ESSENTIAL_FEATURES, ...PROFESSIONAL_EXTRA],
  starter: STARTER_FEATURES,
  growth: [...STARTER_FEATURES, ...GROWTH_EXTRA],
  receptionist: [...STARTER_FEATURES, ...GROWTH_EXTRA, ...RECEPTIONIST_EXTRA],
};

/**
 * Features withheld from EVERY plan until the operator switches the matching
 * launch flag on (src/lib/launch-flags.ts). The code is kept; the ability to
 * run it is not available at launch. A legacy plan that was sold with one of
 * these does not get it back through its plan.
 */
export const LAUNCH_GATED_FEATURES: Partial<Record<FeatureId, LaunchFlag>> = {
  AI_CALL_TRANSFER: "callTransfer",
  AI_EMERGENCY_ROUTING: "callTransfer",
  ADVANCED_CALL_ROUTING: "callTransfer",
  AI_CUSTOM_VOICE: "customVoice",
  CUSTOMER_REACTIVATION: "bulkCampaigns",
  CONTRACT_RENEWAL_AUTOMATION: "bulkCampaigns",
  CRM_INTEGRATION_LIMITED: "crmIntegrations",
  CRM_INTEGRATION_ADVANCED: "crmIntegrations",
};

export function featureIsLaunchEnabled(feature: FeatureId): boolean {
  const flag = LAUNCH_GATED_FEATURES[feature];
  return flag === undefined || launchFlagEnabled(flag);
}

export function isPlanId(value: unknown): value is PlanId {
  return (
    typeof value === "string" && (PLAN_IDS as readonly string[]).includes(value)
  );
}

export function isFeatureId(value: string): value is FeatureId {
  return (FEATURE_IDS as readonly string[]).includes(value);
}

/** The features a plan can use right now: its grants minus anything not launched. */
export function featuresForPlan(plan: PlanId): readonly FeatureId[] {
  return PLAN_FEATURES[plan].filter(featureIsLaunchEnabled);
}

export function orgHasFeature(
  plan: PlanId,
  feature: FeatureId,
): boolean {
  return PLAN_FEATURES[plan].includes(feature) && featureIsLaunchEnabled(feature);
}

/**
 * The cheapest plan sold today that includes `feature`, or null when no sold
 * plan does. Upgrade hints in API responses come from here, so they can never
 * point at a retired plan.
 */
export function soldPlanWith(feature: FeatureId): PublicPlanId | null {
  return PUBLIC_PLAN_IDS.find((plan) => orgHasFeature(plan, feature)) ?? null;
}

export function assertFeature(
  plan: PlanId,
  feature: FeatureId,
): { ok: true } | { ok: false; feature: FeatureId; plan: PlanId } {
  if (orgHasFeature(plan, feature)) return { ok: true };
  return { ok: false, feature, plan };
}

/** Features that Growth unlocks beyond Starter — for contextual upsells. */
export function growthUpsellFeatures(): readonly FeatureId[] {
  return GROWTH_EXTRA;
}

export const FEATURE_LABELS: Record<FeatureId, { en: string; fr: string }> = {
  MISSED_CALL_RECOVERY: {
    en: "Missed-call recovery",
    fr: "Récupération d'appels manqués",
  },
  WEBSITE_LEAD_CAPTURE: {
    en: "Website lead capture",
    fr: "Capture de leads web",
  },
  QUOTE_FOLLOW_UP: {
    en: "Quote follow-up",
    fr: "Relance de soumissions",
  },
  HUMAN_TAKEOVER: {
    en: "Human takeover",
    fr: "Prise en charge humaine",
  },
  BUSINESS_NOTIFICATIONS: {
    en: "Business notifications",
    fr: "Notifications métier",
  },
  BASIC_ANALYTICS: {
    en: "Basic performance dashboard",
    fr: "Tableau de bord de base",
  },
  APPOINTMENT_BOOKING: {
    en: "Appointment booking",
    fr: "Prise de rendez-vous",
  },
  ADVANCED_PIPELINE: {
    en: "Advanced lead pipeline",
    fr: "Pipeline de leads avancé",
  },
  REVENUE_ATTRIBUTION: {
    en: "Revenue attribution",
    fr: "Attribution de revenus",
  },
  REVIEW_AUTOMATION: {
    en: "Google review automation",
    fr: "Automatisation des avis Google",
  },
  ADVANCED_ANALYTICS: {
    en: "Advanced analytics",
    fr: "Analytique avancée",
  },
  EMAIL_AUTOMATION: {
    en: "Email follow-up automation",
    fr: "Relances automatiques par courriel",
  },
  AI_RECEPTIONIST_VOICE: {
    en: "Bilingual AI call answering",
    fr: "Réception d'appels IA bilingue",
  },
  AI_MISSED_CALL_ANSWERING: {
    en: "Missed-call answering",
    fr: "Réponse aux appels manqués",
  },
  AI_AFTER_HOURS_ANSWERING: {
    en: "After-hours, weekend and holiday answering",
    fr: "Réponse le soir, la fin de semaine et les jours fériés",
  },
  AI_IMMEDIATE_ANSWERING: {
    en: "Immediate daytime AI answering",
    fr: "Réponse immédiate par l'IA pendant les heures d'ouverture",
  },
  AI_CUSTOM_SCHEDULES: {
    en: "Custom AI answering schedules",
    fr: "Horaires de réponse personnalisés",
  },
  AI_PHONE_BOOKING: {
    en: "Appointment booking on the call",
    fr: "Prise de rendez-vous pendant l'appel",
  },
  AI_CALL_TRANSFER: {
    en: "Live call transfer to your team",
    fr: "Transfert d'appel en direct vers votre équipe",
  },
  AI_EMERGENCY_ROUTING: {
    en: "Emergency call routing",
    fr: "Acheminement des appels d'urgence",
  },
  AI_CALL_TRANSCRIPTS: {
    en: "Full call transcripts",
    fr: "Transcriptions complètes des appels",
  },
  AI_CUSTOM_VOICE: {
    en: "Custom voice (your own voice)",
    fr: "Voix personnalisée (votre propre voix)",
  },
  CRM_INTEGRATION_LIMITED: {
    en: "Basic CRM integrations",
    fr: "Intégrations CRM de base",
  },
  CRM_INTEGRATION_ADVANCED: {
    en: "Advanced CRM integrations",
    fr: "Intégrations CRM avancées",
  },
  ADVANCED_CALL_ROUTING: {
    en: "Advanced call routing",
    fr: "Acheminement d'appels avancé",
  },
  MULTI_CREW_CALENDARS: {
    en: "Multiple crew calendars",
    fr: "Calendriers d'équipes multiples",
  },
  CUSTOMER_REACTIVATION: {
    en: "Customer reactivation campaigns",
    fr: "Campagnes de réactivation client",
  },
  CONTRACT_RENEWAL_AUTOMATION: {
    en: "Automated contract renewal campaigns",
    fr: "Campagnes automatisées de renouvellement de contrat",
  },
  ADVANCED_REVENUE_ANALYTICS: {
    en: "Advanced revenue analytics",
    fr: "Analytique avancée des revenus",
  },
  ADVANCED_AUTOMATION_WORKFLOWS: {
    en: "Advanced automation workflows",
    fr: "Flux d'automatisation avancés",
  },
};
