import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readJsonBounded } from "@/lib/request-body";
import { phoneSetupRequestSchema } from "@/product/phone-setup/model";
import { phoneSetupDeps } from "@/product/phone-setup/runtime";
import {
  confirmForwarding,
  loadPhoneSetupView,
  savePhoneSetup,
  type SetupResult,
} from "@/product/phone-setup/service";
import { recordSecurityEvent } from "@/product/security/hooks";
import { allows } from "@/product/security/permissions";
import {
  authorizeBusinessMemberOrAdmin,
  type BusinessAccess,
} from "../_shared";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };
type Granted = Extract<BusinessAccess, { ok: true }>;

/**
 * How this business wants to receive its calls. Both connection methods are
 * available on every plan; the answering mode must be one the plan includes.
 *
 * GET   the saved request, the live connection and what is left to do.
 * PUT   save a draft, or submit it. Never buys, assigns or releases a number,
 *       and never changes a line that is already answering calls.
 * POST  { action: "confirm_forwarding" }: the customer's own statement.
 */
const saveSchema = z
  .object({
    expectedVersion: z.number().int().min(0),
    submit: z.boolean(),
    request: phoneSetupRequestSchema,
    notifyEmail: z.string().trim().email().max(200).optional(),
    language: z.enum(["en", "fr"]).optional(),
  })
  .strict();

const actionSchema = z
  .object({ action: z.literal("confirm_forwarding") })
  .strict();

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

const canEdit = (access: Granted) =>
  allows(access.role, "manage_settings", access.via === "admin");

const refused = (result: Extract<SetupResult, { ok: false }>) =>
  reply(
    {
      error: "The phone setup could not be saved.",
      code: result.code,
      issues: result.issues,
      blockers: result.blockers,
    },
    result.status,
  );

function unavailable(error: unknown) {
  console.error("[phone-setup] failed", error);
  return reply(
    { error: "Phone setup is unavailable. Try again.", code: "unavailable" },
    503,
  );
}

async function authorizeEdit(request: NextRequest, id: string) {
  const access = await authorizeBusinessMemberOrAdmin(request, id);
  if (!access.ok) return access;
  if (canEdit(access)) return access;
  return {
    ok: false as const,
    response: reply(
      {
        error: "Only an owner or admin can change the phone setup.",
        code: "forbidden",
      },
      403,
    ),
  };
}

export async function GET(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const access = await authorizeBusinessMemberOrAdmin(request, id);
  if (!access.ok) return access.response;
  try {
    return reply({
      ok: true,
      phoneSetup: await loadPhoneSetupView(
        phoneSetupDeps(),
        access.organization,
        {
          canEdit: canEdit(access),
        },
      ),
    });
  } catch (error) {
    return unavailable(error);
  }
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const access = await authorizeEdit(request, id);
  if (!access.ok) return access.response;
  const body = await readJsonBounded(request).catch(() => undefined);
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) {
    return reply(
      {
        error: "Check the highlighted fields.",
        code: "invalid",
        issues: parsed.error.issues.map((i) => ({
          field: String(
            i.path[0] === "request"
              ? (i.path[1] ?? "request")
              : (i.path[0] ?? ""),
          ),
          code: "invalid",
        })),
      },
      400,
    );
  }
  try {
    const deps = phoneSetupDeps();
    const result = await savePhoneSetup(deps, access.organization, {
      ...parsed.data,
      actor: access.userEmail,
    });
    if (!result.ok) return refused(result);
    // Drafts save themselves as the form is filled in; only a decision is audited.
    if (parsed.data.submit) {
      await recordSecurityEvent({
        organizationId: id,
        actorUserId: access.ctx?.user.id,
        actorEmail: access.userEmail,
        action: "phone_setup_submitted",
        target: "phone_setup",
        // Choices only: no phone number or email goes in the audit detail.
        detail: `${parsed.data.request.method}, ${parsed.data.request.mode}`,
      });
    }
    return reply({
      ok: true,
      waiting: result.waiting,
      phoneSetup: await loadPhoneSetupView(deps, access.organization, {
        canEdit: true,
      }),
    });
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const access = await authorizeEdit(request, id);
  if (!access.ok) return access.response;
  const parsed = actionSchema.safeParse(
    await readJsonBounded(request).catch(() => undefined),
  );
  if (!parsed.success)
    return reply({ error: "Unknown action.", code: "invalid" }, 400);
  try {
    const deps = phoneSetupDeps();
    const result = await confirmForwarding(
      deps,
      access.organization,
      access.userEmail,
    );
    if (!result.ok) return refused(result);
    await recordSecurityEvent({
      organizationId: id,
      actorUserId: access.ctx?.user.id,
      actorEmail: access.userEmail,
      action: "phone_forwarding_confirmed",
      target: "phone_setup",
    });
    return reply({
      ok: true,
      phoneSetup: await loadPhoneSetupView(deps, access.organization, {
        canEdit: true,
      }),
    });
  } catch (error) {
    return unavailable(error);
  }
}
