import { readJsonBounded } from "@/lib/request-body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  authorizeOpsRequest,
  getOpsSecret,
  logOpsAccess,
  missingOpsActorResponse,
  unauthorizedOpsResponse,
} from "@/lib/ops-auth";
import { REFERRAL_CODE_PATTERN } from "@/product/referrals/code";
import { referralRegisterOrganization } from "@/product/referrals/billing-hooks";
import { getSaasStore } from "@/product/saas/runtime";
import { normalizeEmail } from "@/product/saas/store";
import { PLAN_IDS, isPublicPlanId } from "@/product/saas/entitlements";
import { sendActivationInvite } from "@/product/saas/auth/magic-link";
import { trustedSiteOrigin } from "@/product/saas/auth/site-origin";

export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    email: z.string().trim().email().max(200),
    organizationName: z.string().trim().min(2).max(120),
    ownerName: z.string().trim().min(1).max(120),
    locale: z.enum(["en", "fr"]),
    /** Legacy ids parse so a repeated request for an existing customer still resolves; creation refuses them below. */
    plan: z.enum(PLAN_IDS),
    /** Code from the referring customer's link (it is on the audit lead). Optional. */
    referralCode: z.string().trim().regex(REFERRAL_CODE_PATTERN).optional(),
    /** Email the owner a single-use activation link. Accounts are never created from a public form. */
    sendInvite: z.boolean().optional(),
  })
  .strict();

/** Founder-only provisioning for a pilot owner and organization. */
export async function POST(request: NextRequest) {
  // Provisioning changes tenant access, so fail closed even in local/dev when
  // the shared ops secret has not been configured.
  if (!getOpsSecret() || !authorizeOpsRequest(request)) {
    return unauthorizedOpsResponse();
  }

  const audit = logOpsAccess(request, "ops.provision_organization");
  if (!request.headers.get("x-ops-actor")?.trim() || audit.missingActor) {
    return missingOpsActorResponse();
  }

  let json: unknown;
  try {
    json = await readJsonBounded(request);
  } catch {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const input = parsed.data;
  const email = normalizeEmail(input.email);
  const store = getSaasStore();

  try {
    const existingUser = await store.getUserByEmail(email);
    if (existingUser) {
      const memberships = await store.listMembershipsForUser(existingUser.id);
      for (const membership of memberships) {
        const organization = await store.getOrganization(
          membership.organizationId,
        );
        if (organization) {
          logOpsAccess(request, "ops.provision_organization.existing", {
            organizationId: organization.id,
          });
          return NextResponse.json({
            ok: true,
            created: false,
            owner: existingUser,
            organization,
          });
        }
      }
    }

    // Nothing exists for this owner yet, so this is a sale: only today's plans.
    if (!isPublicPlanId(input.plan)) {
      return NextResponse.json(
        { error: "This plan is no longer sold.", code: "plan_not_sold" },
        { status: 400 },
      );
    }

    const created = await store.createOrganizationWithOwner({
      name: input.organizationName,
      ownerEmail: email,
      ownerName: input.ownerName,
      locale: input.locale,
      plan: input.plan,
    });
    logOpsAccess(request, "ops.provision_organization.created", {
      organizationId: created.organization.id,
    });
    // Best effort: a referral problem never fails provisioning.
    const referral = input.referralCode
      ? await referralRegisterOrganization({
          code: input.referralCode,
          organizationId: created.organization.id,
          actor: request.headers.get("x-ops-actor")?.trim() || "ops",
        })
      : undefined;
    let invite: { sent: boolean } | undefined;
    if (input.sendInvite) {
      const origin = trustedSiteOrigin(request.nextUrl.origin);
      const result = await sendActivationInvite({
        email,
        locale: input.locale,
        origin,
        organizationId: created.organization.id,
      }).catch(() => ({ ok: false as const, error: "send failed" }));
      invite = { sent: result.ok };
      logOpsAccess(request, "ops.provision_organization.invite", {
        organizationId: created.organization.id,
        sent: result.ok,
      });
    }
    return NextResponse.json(
      {
        ok: true,
        created: true,
        owner: created.user,
        organization: created.organization,
        ...(referral ? { referral } : {}),
        ...(invite ? { invite } : {}),
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("[ops/provision-organization]", err);
    return NextResponse.json(
      { error: "Failed to provision organization." },
      { status: 500 },
    );
  }
}
