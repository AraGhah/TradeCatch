import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { getReliabilityService } from "@/product/reliability/runtime";

export const dynamic = "force-dynamic";

/**
 * Per-route performance diagnostics (platform administrators only): request
 * counts, error rates, latency percentiles with their bounds, measured
 * averages, database and provider time per request, and the hourly trend.
 * Platform-wide aggregates with route templates only; no business, user or
 * request value is stored or returned. `?hours=` picks the window (1-72, default 24).
 */
export async function GET(request: Request) {
  const access = await authorizeAdminRequest(request);
  if (!access.ok)
    return NextResponse.json(
      { error: access.error },
      { status: access.status },
    );
  const hours = Number(new URL(request.url).searchParams.get("hours") ?? 24);
  const performance = await getReliabilityService().performance(
    Number.isFinite(hours) ? hours : 24,
  );
  return NextResponse.json(
    { ok: true, ...performance },
    { headers: { "Cache-Control": "no-store" } },
  );
}
