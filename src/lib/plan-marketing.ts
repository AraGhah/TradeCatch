/**
 * Marketing views derived from the plan catalog + entitlements. Pricing cards
 * and the comparison table read these helpers so the site cannot advertise a
 * capability a plan does not actually have.
 */
import {
  ADD_ONS,
  CAPABILITIES,
  PLAN_CATALOG,
  PLAN_ORDER,
  PREMIUM_PLAN,
  capabilityAvailability,
  getCapability,
  type Availability,
  type CapabilityId,
  type PlanId,
} from "@/product/saas/plan-catalog";

export type ComparisonMark = "y" | "n";

const AVAILABILITY_TO_MARK: Record<Availability, ComparisonMark> = {
  included: "y",
  none: "n",
};

/**
 * Comparison rows in catalog order, one row per capability. A line no sold plan
 * has today (a launch-gated feature that is switched off) is left out rather
 * than shown as "not included" everywhere.
 */
export function comparisonRowsFromCatalog(): {
  capabilityId: CapabilityId;
  values: ComparisonMark[];
}[] {
  return CAPABILITIES.map((capability) => ({
    capabilityId: capability.id as CapabilityId,
    values: PLAN_ORDER.map(
      (plan) => AVAILABILITY_TO_MARK[capabilityAvailability(plan, capability)],
    ),
  })).filter((row) => row.values.includes("y"));
}

/**
 * Phone connection lines of the comparison table. These describe the service
 * every plan comes with, not a gated feature, so no entitlement stands behind
 * them: choosing a number never depends on the plan.
 */
export const PHONE_SETUP_COMPARISON_ROWS = [
  { id: "dedicatedNumber", mark: "y", about: "number" },
  { id: "keepNumber", mark: "y", about: "number" },
  { id: "setupChoice", mark: "y", about: "setup" },
  { id: "assistedSetup", mark: "y", about: "setup" },
  { id: "noExtraSim", mark: "yes", about: "setup" },
] as const;

/** The card's lines that the plan really has today (a switched-off launch feature drops out). */
export function planCardCapabilityIds(
  plan: keyof typeof PLAN_CATALOG,
): readonly CapabilityId[] {
  return PLAN_CATALOG[plan].cardCapabilities.filter(
    (id) => capabilityAvailability(plan, getCapability(id)) === "included",
  );
}

export function websiteServiceAddOn() {
  return ADD_ONS.websiteService;
}

export { PLAN_ORDER, PREMIUM_PLAN, PLAN_CATALOG };
export type { PlanId, CapabilityId };
