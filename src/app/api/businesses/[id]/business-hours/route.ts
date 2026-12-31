import { NextRequest, NextResponse } from "next/server";
import { readJsonBounded } from "@/lib/request-body";
import {
  effectiveHours,
  saveBusinessHours,
} from "@/product/business-hours/service";
import { defaultProfileSettings } from "@/product/receptionist/profile";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import { getSaasStore } from "@/product/saas/runtime";
import { schedulingFailure } from "@/product/scheduling/http";
import { getSchedulingService } from "@/product/scheduling/runtime";
import { allows } from "@/product/security/permissions";
import { authorizeBusinessMemberOrAdmin, loadClientForOrg } from "../_shared";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Opening hours, closed days, holidays and time zone. The same on every plan. */
export async function GET(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const access = await authorizeBusinessMemberOrAdmin(request, id);
  if (!access.ok) return access.response;
  const profile = await getReceptionistRuntime().profileStore.getProfile(id);
  return NextResponse.json({
    ok: true,
    ...effectiveHours({
      settings: profile?.settings ?? defaultProfileSettings(),
      client: await loadClientForOrg(access.organization),
      organizationTimezone: access.organization.timezone,
    }),
  });
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const access = await authorizeBusinessMemberOrAdmin(request, id);
  if (!access.ok) return access.response;
  if (!allows(access.role, "manage_settings", access.via === "admin")) {
    return NextResponse.json(
      {
        error: "Only an owner or admin can change business hours.",
        code: "forbidden",
      },
      { status: 403 },
    );
  }
  const body = await readJsonBounded(request).catch(() => undefined);
  const runtime = getReceptionistRuntime();
  const saved = await saveBusinessHours(runtime.profileStore, {
    organizationId: id,
    plan: access.organization.plan,
    client: await loadClientForOrg(access.organization),
    body,
    actor: access.userEmail,
  });
  if (!saved.ok) {
    return NextResponse.json(
      {
        error: "Check the business hours.",
        code: "invalid",
        issues: saved.issues,
      },
      { status: 400 },
    );
  }
  await runtime.refresh(true);

  // One zone for the business: the calendar follows the receptionist.
  if (saved.timezone !== access.organization.timezone) {
    await getSaasStore().updateOrganization(id, { timezone: saved.timezone });
    try {
      await getSchedulingService().setTimeZone(id, saved.timezone);
    } catch (error) {
      return schedulingFailure(error, "update timezone");
    }
  }
  return NextResponse.json({ ...saved, saved: true });
}
