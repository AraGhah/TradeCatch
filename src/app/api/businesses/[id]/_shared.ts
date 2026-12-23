import { NextRequest, NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { getMissedCallReadStore } from "@/product/missed-call/runtime";
import type { ClientAccount } from "@/product/missed-call/types";
import { getSaasStore } from "@/product/saas/runtime";
import { requireTenantContext } from "@/product/saas/tenant";
import type { Organization, TenantContext } from "@/product/saas/types";
import {
  orgHasFeature,
  soldPlanWith,
  type FeatureId,
} from "@/product/saas/entitlements";

export type BusinessAccess =
  | {
      ok: true;
      via: "admin" | "member";
      organization: Organization;
      role: "owner" | "admin" | "member" | "viewer";
      userEmail: string;
      ctx?: TenantContext;
    }
  | { ok: false; response: NextResponse };

/**
 * The answer when the business plan does not include `feature`: the same
 * 402 body the /api/app routes send (see forbiddenFeatureResponse), plus the
 * code the dashboard forms already understand.
 */
function planRequired(feature: FeatureId) {
  return NextResponse.json(
    {
      error: "Feature not included in your plan.",
      code: "plan_upgrade_required",
      feature,
      upgrade: soldPlanWith(feature),
    },
    { status: 402 },
  );
}

/**
 * Authorizes a /api/businesses/[id] request. With `options.feature`, the
 * business plan must also include that feature, whoever is asking (an ops
 * bearer included): what a plan includes belongs to the business, not to the
 * person acting on it.
 */
export async function authorizeBusinessMemberOrAdmin(
  request: NextRequest,
  organizationId: string,
  options: { feature?: FeatureId } = {},
): Promise<BusinessAccess> {
  // One session lookup for both questions ("an administrator?", then "a
  // member?"). It used to run twice for every member request: session, user,
  // organization and membership read again, each read a database round trip.
  let tenantLookup: ReturnType<typeof requireTenantContext> | undefined;
  const resolveTenant = () => (tenantLookup ??= requireTenantContext());
  const admin = await authorizeAdminRequest(request, undefined, {
    resolveTenant,
  });
  if (admin.ok) {
    const org = await getSaasStore().getOrganization(organizationId);
    if (!org) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Not found" }, { status: 404 }),
      };
    }
    if (options.feature && !orgHasFeature(org.plan, options.feature)) {
      return { ok: false, response: planRequired(options.feature) };
    }
    return {
      ok: true,
      via: "admin",
      organization: org,
      role: "owner",
      userEmail: admin.ctx?.user.email ?? "ops@tradecatch.local",
      ctx: admin.ctx,
    };
  }

  const tenant = await resolveTenant();
  if (!tenant.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: tenant.error },
        { status: tenant.status },
      ),
    };
  }
  if (tenant.ctx.organization.id !== organizationId) {
    const { recordSecurityEvent } = await import("@/product/security/hooks");
    await recordSecurityEvent({
      organizationId: tenant.ctx.organization.id,
      actorUserId: tenant.ctx.user.id,
      action: "cross_business_denied",
      target: organizationId,
    });
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Not a member of this business." },
        { status: 403 },
      ),
    };
  }
  if (!orgHasFeature(tenant.ctx.organization.plan, "MISSED_CALL_RECOVERY")) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "The Receptionist is not available on this plan." },
        { status: 403 },
      ),
    };
  }
  if (
    options.feature &&
    !orgHasFeature(tenant.ctx.organization.plan, options.feature)
  ) {
    return { ok: false, response: planRequired(options.feature) };
  }
  return {
    ok: true,
    via: "member",
    organization: tenant.ctx.organization,
    role: tenant.ctx.membership.role,
    userEmail: tenant.ctx.user.email,
    ctx: tenant.ctx,
  };
}

export async function loadClientForOrg(
  org: Organization,
): Promise<ClientAccount | null> {
  if (!org.missedCallClientId) return null;
  // Read-only: activation must not require an env-provisioned missed-call
  // client — production legitimately has none in the multi-tenant path.
  try {
    return await getMissedCallReadStore().getClient(org.missedCallClientId);
  } catch {
    return null;
  }
}
