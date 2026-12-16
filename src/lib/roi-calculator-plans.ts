/**
 * The plans the calculator offers, with their prices, read from the plan
 * catalog (which reads src/lib/plans.ts). Kept apart from roi-calculator.ts so
 * the browser bundle gets plain numbers through props and never the catalog.
 */
import { listPlans, type PublicPlanId } from "@/product/saas/plan-catalog";
import type { RoiPlanPrice } from "@/lib/roi-calculator";

export type RoiCalculatorPlan = RoiPlanPrice & { id: PublicPlanId };

/** The publicly sold plans in display order, priced exactly as the catalog prices them. */
export function roiCalculatorPlans(): RoiCalculatorPlan[] {
  return listPlans().map((plan) => ({
    id: plan.id,
    monthly: plan.price.monthly,
    setup: plan.price.setup,
  }));
}
