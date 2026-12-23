import { expect, type APIRequestContext, type APIResponse } from "@playwright/test";
import { isLegacyPlanId, type PlanId } from "../../src/product/saas/entitlements";

type NewAccount = {
  email: string;
  organizationName: string;
  ownerName: string;
  locale: "en" | "fr";
  plan: PlanId;
};

/**
 * Creates an account through the ops route and returns that response.
 *
 * New accounts can only be sold today's plans, so a legacy plan stands for an
 * EXISTING customer: the account is created on a sold plan and platform staff
 * then set the plan it was originally sold with, which is still allowed.
 */
export async function provisionAccount(
  request: APIRequestContext,
  headers: Record<string, string>,
  account: NewAccount,
): Promise<APIResponse> {
  const legacy = isLegacyPlanId(account.plan);
  const response = await request.post("/api/missed-call/ops/provision-organization", {
    headers,
    data: legacy ? { ...account, plan: "essential" } : account,
  });
  if (legacy && response.status() === 201) {
    const { organization } = (await response.json()) as { organization: { id: string } };
    const patched = await request.patch(`/api/businesses/${organization.id}`, {
      headers,
      data: { subscriptionPlan: account.plan },
    });
    expect(patched.status()).toBe(200);
  }
  return response;
}
