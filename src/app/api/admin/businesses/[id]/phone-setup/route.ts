import { z } from "zod";
import { roleAllows } from "@/lib/admin-rbac";
import { adminReply, guardAdmin } from "@/lib/admin-route";
import { readJsonBody } from "@/lib/request-body";
import { recordAdminAction } from "@/product/admin-console/audit";
import { phoneNumberDeps, phoneSetupDeps } from "@/product/phone-setup/runtime";
import {
  applyPhoneSetup,
  assignExistingNumber,
  checkRouting,
  loadPhoneSetupView,
  provisionNumber,
  releasePurchaseLock,
  restorePhoneSetup,
  type SetupResult,
} from "@/product/phone-setup/service";
import { getSaasStore } from "@/product/saas/runtime";
import {
  CANADIAN_AREA_CODES,
  normalizeContactE164,
} from "@/product/telephony/phone-settings";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const ID = /^[A-Za-z0-9_-]{4,80}$/;

/** Typed by the administrator before money is spent. */
const PURCHASE_CONFIRMATION = "BUY";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("check_routing") }).strict(),
  z.object({ action: z.literal("apply_setup") }).strict(),
  z.object({ action: z.literal("restore_previous") }).strict(),
  z
    .object({
      action: z.literal("assign_number"),
      number: z
        .string()
        .max(32)
        .transform((value, ctx) => {
          const e164 = normalizeContactE164(value);
          if (e164) return e164;
          ctx.addIssue({ code: "custom", message: "invalid_phone" });
          return z.NEVER;
        }),
    })
    .strict(),
  z
    .object({
      action: z.literal("provision_number"),
      confirm: z.literal(PURCHASE_CONFIRMATION),
      areaCode: z
        .string()
        .refine((v) => CANADIAN_AREA_CODES.has(v))
        .optional(),
    })
    .strict(),
  z.object({ action: z.literal("release_purchase_lock") }).strict(),
]);

/** These spend money, or unlock spending it: full administrators only. */
const MONEY_ACTIONS = new Set(["provision_number", "release_purchase_lock"]);

export async function GET(request: Request, { params }: Params) {
  const guard = await guardAdmin(request, "admin.read");
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const organization = ID.test(id)
    ? await getSaasStore().getOrganization(id)
    : null;
  if (!organization) return adminReply({ error: "Business not found." }, 404);
  try {
    return adminReply({
      ok: true,
      phoneSetup: await loadPhoneSetupView(phoneSetupDeps(), organization, {
        canEdit: false,
      }),
    });
  } catch (error) {
    console.error("[admin] phone setup read failed", error);
    return adminReply({ error: "Phone setup is unavailable." }, 503);
  }
}

export async function POST(request: Request, { params }: Params) {
  const guard = await guardAdmin(request, "business.write");
  if (!guard.ok) return guard.response;
  const { actor } = guard.access;
  const { id } = await params;
  const organization = ID.test(id)
    ? await getSaasStore().getOrganization(id)
    : null;
  if (!organization) return adminReply({ error: "Business not found." }, 404);
  const read = await readJsonBody(request, 1024);
  if (!read.ok) return adminReply({ error: read.error }, read.status);
  const parsed = actionSchema.safeParse(read.data);
  if (!parsed.success) {
    return adminReply(
      {
        error: "Check the details and try again.",
        code: "invalid",
        fields: parsed.error.issues.map((issue) => String(issue.path[0] ?? "")),
      },
      400,
    );
  }
  const body = parsed.data;
  if (
    MONEY_ACTIONS.has(body.action) &&
    !roleAllows(actor.role, "admin.manage")
  ) {
    return adminReply(
      { error: "Your role cannot do this.", code: "forbidden" },
      403,
    );
  }

  const who = actor.email ?? actor.label;
  try {
    const deps = await phoneNumberDeps();
    let result: SetupResult;
    switch (body.action) {
      case "check_routing":
        result = await checkRouting(deps, organization, who);
        break;
      case "apply_setup":
        result = await applyPhoneSetup(deps, organization, who);
        break;
      case "restore_previous":
        result = await restorePhoneSetup(deps, organization, who);
        break;
      case "assign_number":
        result = await assignExistingNumber(deps, organization, {
          numberE164: body.number,
          actor: who,
        });
        break;
      case "provision_number":
        result = await provisionNumber(deps, organization, {
          areaCode: body.areaCode,
          actor: who,
        });
        break;
      case "release_purchase_lock":
        result = await releasePurchaseLock(deps, organization, who);
        break;
    }
    await recordAdminAction(actor, {
      action: `admin_phone_${body.action}`,
      organizationId: id,
      target: id,
      outcome: result.ok ? undefined : "failed",
      detail: result.ok
        ? undefined
        : [result.code, ...(result.blockers ?? [])].join(", "),
    });
    if (!result.ok) {
      return adminReply(
        {
          error: "The phone setup was not changed.",
          code: result.code,
          blockers: result.blockers ?? result.issues?.map((i) => i.code),
        },
        result.status,
      );
    }
    const fresh = (await getSaasStore().getOrganization(id)) ?? organization;
    return adminReply({
      ok: true,
      phoneSetup: await loadPhoneSetupView(deps, fresh, { canEdit: false }),
    });
  } catch (error) {
    console.error("[admin] phone setup action failed", error);
    await recordAdminAction(actor, {
      action: `admin_phone_${body.action}`,
      organizationId: id,
      target: id,
      outcome: "failed",
      detail: "unexpected error",
    });
    return adminReply(
      { error: "The phone setup could not be changed.", code: "unavailable" },
      503,
    );
  }
}
