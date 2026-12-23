import { cookies } from "next/headers";
import { independentReads } from "@/lib/postgres-pool";
import { canManageBilling } from "./billing-access";
import { isPlatformAdminUser } from "@/product/saas/platform-admin";
import {
  featuresForPlan,
  orgHasFeature,
  soldPlanWith,
  type FeatureId,
} from "./entitlements";
import { getSaasStore } from "./runtime";
import { getAuthSecret } from "./auth/secret";
import { SESSION_COOKIE, verifySessionClaims } from "./auth/session-token";
import type { TenantContext } from "./types";

export { getAuthSecret };

export async function readSessionClaimsFromCookies(): Promise<{
  claims: Awaited<ReturnType<typeof verifySessionClaims>>;
  secret: string | null;
}> {
  const secret = getAuthSecret();
  if (!secret) return { claims: null, secret: null };
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return { claims: null, secret };
  const claims = await verifySessionClaims(token, secret);
  return { claims, secret };
}

/**
 * Full tenant context for Server Components / route handlers.
 * Verifies signed cookie then loads org membership from the SaaS store
 * (revocation + status checks).
 */
async function resolveTenantContext(
  billingOnly = false,
): Promise<
  | { ok: true; ctx: TenantContext }
  | { ok: false; status: 401 | 403; error: string }
> {
  const { claims, secret } = await readSessionClaimsFromCookies();
  if (!secret) {
    return {
      ok: false,
      status: 401,
      error: "Auth is not configured (AUTH_SECRET).",
    };
  }
  if (!claims) {
    return { ok: false, status: 401, error: "Not authenticated." };
  }

  const store = getSaasStore();
  const session = await store.getSession(claims.sid);
  if (
    !session ||
    session.revokedAt ||
    Date.parse(session.expiresAt) <= Date.now()
  ) {
    return { ok: false, status: 401, error: "Session expired." };
  }
  if (session.userId !== claims.uid || session.organizationId !== claims.oid) {
    return { ok: false, status: 401, error: "Session mismatch." };
  }

  // Together on a warm pool; in a row on a Worker, where each parallel read
  // would open its own database connection (see prefersSequentialReads).
  const [user, organization, membership] = await independentReads([
    () => store.getUser(claims.uid),
    () => store.getOrganization(claims.oid),
    () => store.getMembership(claims.oid, claims.uid),
  ] as const);

  if (!user || !organization || !membership) {
    return { ok: false, status: 403, error: "Membership not found." };
  }
  if (organization.status !== "active" && !billingOnly) {
    return { ok: false, status: 403, error: "Organization is not active." };
  }

  if (billingOnly && !canManageBilling(membership.role)) {
    return {
      ok: false,
      status: 403,
      error: "Billing requires an owner or administrator.",
    };
  }

  // Being on the administrator list identifies a person; it grants nothing by
  // itself. Cross-tenant power (`isPlatformAdmin`) additionally needs a second
  // factor verified for this very session, so every access helper that checks
  // `ctx.isPlatformAdmin` is covered without each one remembering to ask.
  const adminIdentity = isPlatformAdminUser(user);
  let adminVerified = false;
  if (adminIdentity) {
    const { getSecurityService } = await import("@/product/security/runtime");
    adminVerified = await getSecurityService().sessionAllowsAdmin(
      user.id,
      session.id,
    );
  }

  return {
    ok: true,
    ctx: {
      session,
      user,
      organization,
      membership,
      features:
        organization.status === "active"
          ? featuresForPlan(organization.plan)
          : [],
      isPlatformAdminIdentity: adminIdentity,
      isPlatformAdmin: adminIdentity && adminVerified,
      accessExpiresAt: claims.exp,
    },
  };
}

export function tenantHasFeature(
  ctx: TenantContext,
  feature: FeatureId,
): boolean {
  return orgHasFeature(ctx.organization.plan, feature);
}

export function forbiddenFeatureResponse(feature: FeatureId) {
  return Response.json(
    {
      error: "Feature not included in your plan.",
      feature,
      upgrade: soldPlanWith(feature),
    },
    { status: 402 },
  );
}

export function unauthorizedTenantResponse(message = "Unauthorized") {
  return Response.json({ error: message }, { status: 401 });
}

/** Normal application access always requires an active organization. */
export function requireTenantContext() {
  return resolveTenantContext();
}

export type TenantFeatureGate =
  | { ok: true; ctx: TenantContext }
  | { ok: false; response: Response };

/**
 * A signed-in, active tenant whose plan includes `feature`. Fails in the same
 * order and with the same bodies routes always used: 401 (every auth failure,
 * including an inactive organization) before 402 for a missing feature.
 * Pinned by tests/unit/tenant-feature-gate.test.ts.
 */
export async function requireTenantFeature(
  feature: FeatureId,
): Promise<TenantFeatureGate> {
  const auth = await requireTenantContext();
  if (!auth.ok) {
    return { ok: false, response: unauthorizedTenantResponse(auth.error) };
  }
  if (!tenantHasFeature(auth.ctx, feature)) {
    return { ok: false, response: forbiddenFeatureResponse(feature) };
  }
  return { ok: true, ctx: auth.ctx };
}

/** Billing recovery only. Never use this helper to authorize product features. */
export function requireBillingContext() {
  return resolveTenantContext(true);
}
