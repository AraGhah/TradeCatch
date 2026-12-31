import { NextRequest, NextResponse } from "next/server";
import { guardOpsRequest } from "@/lib/ops-auth";
import { runForwardingChecks } from "@/product/phone-setup/forwarding-check";
import { forwardingCheckDeps } from "@/product/phone-setup/runtime";

export const dynamic = "force-dynamic";

/** Cron, every 15 minutes: finish open forwarding checks and start the weekly ones due. */
async function tick(request: NextRequest) {
  const refusal = guardOpsRequest(
    request,
    "phone_setup.forwarding_checks.tick",
  );
  if (refusal) return refusal;
  return NextResponse.json({
    ok: true,
    ...(await runForwardingChecks(forwardingCheckDeps())),
  });
}

export const GET = tick;
export const POST = tick;
