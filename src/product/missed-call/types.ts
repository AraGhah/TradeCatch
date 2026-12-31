/**
 * Module A — Missed-call recovery domain types.
 */
import type { BusinessHours } from "@/product/business-hours/model";

export type CallDisposition =
  "missed" | "answered" | "abandoned" | "after_hours_missed";

export type ConversationLanguage = "fr" | "en";

export type WorkflowStatus =
  | "started"
  | "awaiting_customer"
  | "awaiting_technician"
  | "awaiting_human"
  | "completed"
  | "stopped";

export type WorkflowStopReason =
  | "opt_out"
  | "duplicate_suppressed"
  | "call_answered"
  | "call_abandoned_no_sms"
  | "technician_declined"
  | "technician_timeout"
  | "customer_timeout"
  | "manual_stop"
  | "outside_service_area"
  | "completed";

export type CollectionStep =
  | "language"
  | "name"
  | "address"
  | "description"
  | "photo"
  | "preferred_time"
  | "done";

export type OutcomeStatus =
  | "open"
  | "technician_accepted"
  | "technician_declined"
  | "customer_unreachable"
  | "resolved"
  | "cancelled"
  | "human_review";

export type ServiceAreaVerdict = "inside" | "outside" | "uncertain";

export type UrgencyLevel = "routine" | "priority" | "critical";

export type UrgencyClassification = {
  level: UrgencyLevel;
  source: string;
  requiresHuman: boolean;
  escalated: boolean;
  matchedKeyword?: string;
  /** Why: the caller's own words that set the level ("c'est quand même urgent"). */
  reason?: string;
};

export type ServiceAreaRule = {
  id: string;
  label: string;
  matchTokens: string[];
};

export type UrgencyRubricEntry = {
  id: string;
  level: UrgencyLevel;
  keywordsFr: string[];
  keywordsEn: string[];
};

export type TechnicianRole = "primary" | "backup" | "owner";

export type TechnicianRosterEntry = {
  id: string;
  name: string;
  phone: string;
  role: TechnicianRole;
  active: boolean;
};

export type OnCallScheduleSlot = {
  day: number;
  start: string;
  end: string;
  technicianId: string;
};

export type EscalationPolicy = {
  primaryResponseMs: number;
  backupResponseMs: number;
  ownerResponseMs: number;
};

/** Max time waiting for customer SMS answers before abandoning collection. */
export type ClientTimeouts = {
  customerCollectionMs: number;
  /** Hard cap on inbound customer messages per workflow so a confused or
   * abusive caller can't loop the automated SMS conversation forever
   * within the collection window. Defaults to 20 when unset. */
  maxCustomerMessages?: number;
};

export type EscalationStage = "primary" | "backup" | "owner" | "exhausted";

export type TechnicianAlertRecord = {
  technicianId: string;
  phone: string;
  sentAt: string;
  stage: EscalationStage;
  /** Short opaque token included in the job-card SMS; replies must carry it. */
  actionToken: string;
  respondedAt?: string;
  response?: "accepted" | "declined" | "call_customer" | "timed_out";
};

export type ClientAccount = {
  id: string;
  name: string;
  contractorDisplayName: string;
  timezone: string;
  businessHours: BusinessHours;
  serviceAreaNotes?: string;
  approvedServiceAreas: ServiceAreaRule[];
  urgencyRubric: UrgencyRubricEntry[];
  technicianRoster: TechnicianRosterEntry[];
  mainTechnicianId: string;
  backupTechnicianIds: string[];
  ownerTechnicianId?: string;
  onCallSchedule: OnCallScheduleSlot[];
  escalationPolicy: EscalationPolicy;
  timeouts?: ClientTimeouts;
  onCallTechnicians: Technician[];
  approvedQuestions: ApprovedQuestion[];
  smsFromNumber: string;
  optOutKeywords: string[];
  duplicateWindowMs: number;
  humanReviewPhone?: string;
  /**
   * Owner switch for AI replies to customers who text first (see
   * product/sms-receptionist). Unset means on; `false` turns it off.
   */
  aiSmsReplies?: boolean;
};

export type ApprovedQuestion = {
  id: CollectionStep;
  enabled: boolean;
  promptFr: string;
  promptEn: string;
  required: boolean;
};

export type Technician = {
  id: string;
  name: string;
  phone: string;
  active: boolean;
};

export type CallRecord = {
  id: string;
  clientAccountId: string;
  callerE164: string;
  calledAt: string;
  disposition: CallDisposition;
  durationSeconds?: number;
  twilioCallSid?: string;
  recordingUrl?: string | null;
};

export type CollectedLead = {
  language: ConversationLanguage;
  customerName?: string;
  serviceAddress?: string;
  issueDescription?: string;
  photoUrls: string[];
  /** Free-text best time to be reached back, e.g. "after 5pm". Collected
   * only when the client enables the `preferred_time` approved question. */
  preferredContactTime?: string;
};

export type WorkflowEvent = {
  at: string;
  type: string;
  detail?: string;
};

export type MissedCallWorkflow = {
  id: string;
  clientAccountId: string;
  callId: string;
  callerE164: string;
  status: WorkflowStatus;
  stopReason?: WorkflowStopReason;
  currentStep: CollectionStep;
  collected: CollectedLead;
  serviceArea?: ServiceAreaVerdict;
  serviceAreaFlagged?: boolean;
  urgency?: UrgencyClassification;
  humanReviewRequired?: boolean;
  /** Inbound customer SMS count while awaiting_customer — see
   * ClientTimeouts.maxCustomerMessages. */
  inboundMessageCount?: number;
  assignedTechnicianId?: string;
  /** Index into escalationChainIds (or live getEscalationChain); -1 before first alert. */
  escalationIndex: number;
  escalationStage: EscalationStage;
  /** Snapshot of technician IDs at first alert — do not re-resolve from schedule mid-workflow. */
  escalationChainIds?: string[];
  technicianAlertedAt?: string;
  technicianAlerts: TechnicianAlertRecord[];
  leadId?: string;
  outcome: OutcomeStatus;
  events: WorkflowEvent[];
  createdAt: string;
  updatedAt: string;
  /**
   * Optimistic-concurrency token. Stores increment on each successful save;
   * concurrent writers with a stale version fail closed.
   */
  version?: number;
  dedupeKey: string;
  /** ISO timestamp when customer collection started (for timeout). */
  collectionStartedAt?: string;
  /** ISO timestamp until which another worker holds the escalation lease. */
  escalationClaimUntil?: string;
  /** True while accept is recorded but customer notify SMS has not succeeded. */
  acceptNotifyPending?: boolean;
};

export type ConversationMessage = {
  at: string;
  direction: "inbound" | "outbound";
  fromE164: string;
  toE164: string;
  body: string;
  mediaUrls?: string[];
  actor?: "customer" | "technician" | "system";
};

export type SmsSuppressionRecord = {
  clientAccountId: string;
  phoneE164: string;
  channel: "sms";
  /**
   * customer_outbound — blocks recovery texts to this number as a customer.
   * all — blocks every SMS to this number (rare; explicit manual).
   * Technician STOP defaults to customer_outbound so job cards still deliver.
   */
  scope?: "customer_outbound" | "all";
  source: "customer_keyword" | "manual" | "provider" | "technician_keyword";
  at: string;
  /** Local vs provider sync state for Twilio Advanced Opt-Out / Messaging. */
  providerStatus: "local_only" | "synced" | "pending" | "error";
  providerDetail?: string;
  /** Evidence if the customer later re-consents (kept for audit). */
  reConsentEvidence?: {
    at: string;
    method: string;
    note?: string;
  };
  note?: string;
};

export type LeadRecord = {
  id: string;
  clientAccountId: string;
  workflowId: string;
  callId: string;
  callerE164: string;
  customerName?: string;
  serviceAddress?: string;
  issueDescription?: string;
  photoUrls: string[];
  preferredContactTime?: string;
  serviceArea?: ServiceAreaVerdict;
  serviceAreaFlagged: boolean;
  urgency?: UrgencyClassification;
  humanReviewRequired: boolean;
  conversation: ConversationMessage[];
  techniciansAlerted: TechnicianAlertRecord[];
  technicianResponseMs?: number;
  jobAccepted?: boolean;
  becameBooking?: boolean;
  estimatedValue?: number;
  finalValue?: number;
  manualCorrections: ManualCorrection[];
  outcome: OutcomeStatus;
  createdAt: string;
  updatedAt: string;
};

export type ManualCorrection = {
  at: string;
  field: string;
  previousValue: unknown;
  newValue: unknown;
  note?: string;
};

export type InboundSms = {
  fromE164: string;
  toE164: string;
  body: string;
  mediaUrls?: string[];
  messageSid?: string;
};

export type OutboundSms = {
  outboxId?: string;
  toE164: string;
  fromE164: string;
  body: string;
  mediaUrl?: string;
  /**
   * An owner/staff alert rather than a message to an external caller.
   * Exempts the send from the per-recipient billing-abuse rate limit, since
   * every alert for a business shares one fixed recipient regardless of
   * which caller triggered it — see src/product/missed-call/twilio.ts.
   */
  internal?: boolean;
};

export type OutboundMessageStatus =
  | "queued"
  | "sending"
  | "retry"
  /** Twilio REST accepted the message (not yet carrier-delivered). */
  | "sent"
  | "delivered"
  | "undelivered"
  /** Provider may have accepted a timed-out request. Reconcile; do not resend. */
  | "uncertain"
  | "dead";

/** Durable SMS outbox row (Postgres mc_outbound_messages / memory mirror). */
export type OutboundMessageRecord = {
  id: string;
  workflowId?: string;
  clientAccountId: string;
  toE164: string;
  fromE164: string;
  body: string;
  status: OutboundMessageStatus;
  providerSid?: string;
  /** Last Twilio MessageStatus callback value when known. */
  providerStatus?: string;
  attempts: number;
  lastError?: string;
  /** Correlates with workflow event detail (e.g. opening_fr). */
  detail?: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
  deliveredAt?: string;
};

export type SmsPort = {
  send(message: OutboundSms): Promise<{ sid: string }>;
  /**
   * Best-effort provider hook after a local STOP/ARRET suppression is recorded.
   * Twilio Advanced Opt-Out (Console) must be enabled for carrier-level STOP;
   * this hook does not claim provider sync unless a real Opt-Out API confirms it.
   * Implementations may no-op when credentials are absent.
   */
  syncOptOut?(input: {
    phoneE164: string;
    fromE164: string;
  }): Promise<{ ok: boolean; detail?: string }>;
};

export type Clock = {
  now(): Date;
};
