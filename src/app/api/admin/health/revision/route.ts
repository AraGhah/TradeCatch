import { adminReply, guardAdmin } from "@/lib/admin-route";
import { healthRevision } from "@/product/admin-console/health";
import { getReliabilityService } from "@/product/reliability/runtime";

export const dynamic = "force-dynamic";

/**
 * Whether the System Health view changed, without loading it: the console
 * polls this every few seconds and re-reads /api/admin/health only when the
 * revision moves (or the full view is old). Same permission as the view; the
 * answer carries no incident, business or provider data.
 */
export async function GET(request: Request) {
  const guard = await guardAdmin(request, "admin.read");
  if (!guard.ok) return guard.response;
  try {
    const reliability = getReliabilityService();
    const [incidents, monitor] = await Promise.all([
      reliability.listIncidents(),
      reliability.monitor(),
    ]);
    return adminReply({
      ok: true,
      revision: healthRevision(incidents, monitor.state),
      monitor: monitor.state,
    });
  } catch (error) {
    console.error("[admin] health revision failed", error);
    return adminReply({ error: "Health data is unavailable." }, 503);
  }
}
