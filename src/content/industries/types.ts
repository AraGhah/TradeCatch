/**
 * Types for the industry registry (src/content/industries).
 *
 * The registry is MARKETING content: which industry pages exist, what they say
 * and whether they are public. It is deliberately separate from backend
 * feature flags (src/lib/launch-flags.ts) and tenant entitlements
 * (src/product/saas/entitlements.ts). Publishing a page never switches a
 * feature on, and switching a feature on never publishes a page. The two meet
 * in one place only: the capability catalogue (capabilities.ts), whose
 * statuses are checked against the entitlement table by the unit tests.
 */

export const INDUSTRY_LOCALES = ["en", "fr"] as const;
export type IndustryLocale = (typeof INDUSTRY_LOCALES)[number];

/** One string per locale. Both are required: the validator rejects blanks. */
export type Localized<T = string> = Record<IndustryLocale, T>;

/**
 * draft: being written, never rendered (404) and never listed.
 * review: complete copy waiting on a product or owner decision. 404 in
 *   production; renders with noindex only when INDUSTRY_PREVIEW=1 is set on
 *   the server. Never in the sitemap or the menu.
 * published: public, indexed, in the sitemap, the directory and the menu.
 */
export type PublicationState = "draft" | "review" | "published";

/**
 * supported: works today on a plan that is sold, verified against the code.
 * request-only: the caller's request is captured and handed to the team, but
 *   TradeCatch does not complete it on its own for this industry.
 * unavailable: not offered. Never advertised.
 */
export type CapabilityStatus = "supported" | "request-only" | "unavailable";

/**
 * How the receptionist's intake is shaped today. The voice agent's intake
 * (agents/receptionist/agent.py record_details + book_appointment, and the
 * "TAKING A REQUEST" rules in src/product/receptionist/agent-config.ts) asks
 * for the street address of the work and refuses to book without one. That
 * fits businesses that go to the customer, not businesses the customer
 * visits.
 */
export type IntakeModel =
  /** Work happens at the caller's address: trades, maintenance. */
  | "service-address"
  /** The caller comes to the business (salon, garage) or to a listing. */
  | "on-premises";

export type IndustryKind = "sector" | "trade";

/** The two columns of the Solutions menu. */
export const MENU_GROUPS = ["field", "appointment"] as const;
export type MenuGroup = (typeof MENU_GROUPS)[number];

/** Icons of the Solutions menu (src/components/solutions-nav.tsx). */
export type MenuIconId =
  | "plumbing"
  | "hvac"
  | "electrical"
  | "landscaping"
  | "snow"
  | "construction"
  | "restaurant"
  | "barber"
  | "salon"
  | "realEstate"
  | "auto"
  | "fitness";

/**
 * An industry's place in the Solutions menu. Entries without one (Home
 * services, Property management) keep their page and stay in the directory.
 */
export type MenuPlacement = {
  group: MenuGroup;
  order: number;
  icon: MenuIconId;
  /** Shorter name for the menu, when the page title is too long for it. */
  title?: Localized;
  /** A few words, shown under the name. Same copy rules as the page. */
  line: Localized;
};

export type CapabilityId =
  | "bilingualAnswering"
  | "requestIntake"
  | "urgencyFlag"
  | "missedCallTextBack"
  | "ownerAlerts"
  | "callHistory"
  | "textBusinessInfo"
  | "appointmentRequests"
  | "phoneBooking"
  | "appointmentReminders"
  | "quoteFollowUp"
  | "liveTransfer"
  | "reviewRequests"
  | "renewalCampaigns"
  | "industryIntakeFields";

/**
 * How a call can end. "handled" is something TradeCatch finishes by itself
 * (an address texted, an estimate followed up), with nothing to confirm.
 */
export type OutcomeKind = "confirmed" | "requested" | "handled" | "humanFollowUp";

/** Hand-drawn, original SVG motif shown in a photo slot until licensed photography is approved. */
export type ArtMotif =
  | "toolbelt"
  | "keys"
  | "garage"
  | "salon"
  | "building"
  | "pipe"
  | "airflow"
  | "spark"
  | "roof"
  | "leaf"
  | "snow"
  | "table"
  | "bell"
  | "ledger"
  | "pole"
  | "scissors"
  | "frame"
  | "dumbbell";

/** Small drawn icon on a benefit card (src/components/industries/BenefitIcon.tsx). */
export type BenefitIconId =
  | "languages"
  | "address"
  | "urgent"
  | "followUp"
  | "alert"
  | "calendar"
  | "same"
  | "shield"
  | "note"
  | "text";

/**
 * A slot for owner-supplied, licensed photography. `src` stays undefined until
 * the owner provides an image they hold the rights to (see
 * docs/industries/README.md). Until then the slot renders the SVG motif.
 */
export type PhotoSlot = {
  id: string;
  motif: ArtMotif;
  /** Describes the intended photo; used as alt text once a photo is supplied. */
  alt: Localized;
  /** Short caption shown on the original composition. */
  caption: Localized;
  /** Path under /public, set only after the owner approves a licensed image. */
  src?: string;
  width?: number;
  height?: number;
};

export type Benefit = { icon: BenefitIconId; title: Localized; body: Localized };
export type Problem = { title: Localized; body: Localized };
export type Faq = {
  q: Localized;
  a: Localized;
  /**
   * The answer once live call transfer is switched on (LAUNCH_ENABLE_CALL_TRANSFER),
   * for an answer that says calls are not transferred. The only place a transfer
   * may be described.
   */
  aWhenTransfer?: Localized;
};

export type DemoLine = { speaker: "caller" | "receptionist"; text: Localized };
export type DemoField = { label: Localized; value: Localized };

export type DemoScenario = {
  /** "Fictional caller" style framing, shown above the transcript. */
  setup: Localized;
  lines: DemoLine[];
  fields: DemoField[];
  outcome: {
    kind: OutcomeKind;
    /** Capability that makes this outcome possible; checked by the validator. */
    capability: CapabilityId;
    title: Localized;
    body: Localized;
  };
};

export type WorkflowOutcome = {
  kind: OutcomeKind;
  capability: CapabilityId;
  /** One question and one answer: the fictional call that leads to this outcome. */
  exchange: { caller: Localized; receptionist: Localized };
  title: Localized;
  body: Localized;
};

export type FeatureTab = {
  id: string;
  capability: CapabilityId;
  label: Localized;
  title: Localized;
  body: Localized;
  points: Localized<string[]>;
};

export type ChildTradeSection = {
  /** Registry id of the trade entry this section belongs to. */
  tradeId: string;
  headline: Localized;
  focus: Localized<string[]>;
};

/** Everything an industry page can show. Optional sections are omitted when absent. */
export type IndustryPageContent = {
  hero: {
    eyebrow: Localized;
    /** Two short lines: rendered as two lines of the h1. */
    headline: Localized<[string, string]>;
    subheading: Localized;
  };
  photos?: PhotoSlot[];
  problems: Problem[];
  benefits: Benefit[];
  demo: DemoScenario;
  workflow: {
    inbound: Localized;
    middle: Localized;
    outcomes: WorkflowOutcome[];
  };
  tabs?: FeatureTab[];
  trades?: ChildTradeSection[];
  faqs: Faq[];
  cta: { title: Localized; body: Localized };
};

export type IndustryEntry = {
  /** Stable id. Never rename: analytics, demo context and links use it. */
  id: string;
  /** URL segment, identical in both locales: /industries/<slug>, /fr/industries/<slug>. */
  slug: string;
  kind: IndustryKind;
  parentId?: string;
  state: PublicationState;
  /** Why an entry is not published (shown in the readiness docs and tests). */
  stateReason?: string;
  intakeModel: IntakeModel;
  title: Localized;
  /** One line for the directory and the menu. */
  summary: Localized;
  seo: { title: Localized; description: Localized };
  /** What this industry's copy relies on, with the status the copy assumes. */
  capabilities: Partial<Record<CapabilityId, CapabilityStatus>>;
  /**
   * Every published sector has a page. A trade is always a section of its
   * parent's page and may have a page of its own as well.
   */
  page?: IndustryPageContent;
  /** Where it sits in the Solutions menu. Needs a page to be listed. */
  menu?: MenuPlacement;
  /** Order in the directory (lower first). */
  order: number;
};
