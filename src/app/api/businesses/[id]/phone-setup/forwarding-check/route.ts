import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readJsonBounded } from "@/lib/request-body";
import {
  loadForwardingCheckView,
  setWeeklyCheck,
  startForwardingCheck,
} from "@/product/phone-setup/forwarding-check";
import { forwardingCheckDeps } from "@/product/phone-setup/runtime";
import { recordSecurityEvent } from "@/product/security/hooks";
import { allows } from "@/product/security/permissions";
import { authorizeBusinessMemberOrAdmin } from "../../_shared";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * Automatic proof that the customer's carrier forwards calls.
 *
 * GET   the last check and the weekly setting.
 * POST  { action: "start" } places one real call to the saved business number
 *       (never to a number from the request), or
 *       { action: "set_weekly", enabled }.
 */
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }).strict(),
  z.object({ action: z.literal("set_weekly"), enabled: z.boolean() }).strict(),
]);

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

function unavailable(error: unknown) {
  console.error("[forwarding-check] failed", error);
  return reply(
    {
      error: "The forwarding check is unavailable. Try again.",
      code: "unavailable",
    },
    503,
  );
}

async function authorize(request: NextRequest, id: string) {
  const access = await authorizeBusinessMemberOrAdmin(request, id);
  if (!access.ok) return access;
  if (allows(access.role, "manage_settings", access.via === "admin")) {
    return access;
  }
  return {
    ok: false as const,
    response: reply(
      {
        error: "Only an owner or admin can check forwarding.",
        code: "forbidden",
      },
      403,
    ),
  };
}

export async function GET(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const access = await authorize(request, id);
  if (!access.ok) return access.response;
  try {
    return reply({
      ok: true,
      forwardingCheck: await loadForwardingCheckView(forwardingCheckDeps(), id),
    });
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const access = await authorize(request, id);
  if (!access.ok) return access.response;
  const parsed = actionSchema.safeParse(
    await readJsonBounded(request).catch(() => undefined),
  );
  if (!parsed.success) {
    return reply({ error: "Unknown action.", code: "invalid" }, 400);
  }
  try {
    const deps = forwardingCheckDeps();
    const actor = access.userEmail;
    const result =
      parsed.data.action === "start"
        ? await startForwardingCheck(deps, access.organization, {
            trigger: "manual",
            actor,
          })
        : await setWeeklyCheck(deps, access.organization, {
            enabled: parsed.data.enabled,
            actor,
          });
    if (!result.ok) {
      return reply(
        { error: "The forwarding check did not run.", code: result.code },
        result.status,
      );
    }
    await recordSecurityEvent({
      organizationId: id,
      actorUserId: access.ctx?.user.id,
      actorEmail: actor,
      action:
        parsed.data.action === "start"
          ? "phone_forwarding_check_started"
          : "phone_forwarding_weekly_changed",
      target: "phone_setup",
      detail:
        parsed.data.action === "set_weekly"
          ? parsed.data.enabled
            ? "on"
            : "off"
          : undefined,
    });
    return reply({
      ok: true,
      forwardingCheck: await loadForwardingCheckView(deps, id),
    });
  } catch (error) {
    return unavailable(error);
  }
}
