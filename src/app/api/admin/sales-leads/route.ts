import { z } from "zod";
import { adminReply, guardAdmin } from "@/lib/admin-route";
import { databaseFailureCode } from "@/lib/postgres-pool";
import { listSalesLeads } from "@/product/sales-crm/service";

export const dynamic = "force-dynamic";

const params = z
  .object({ page: z.coerce.number().int().min(1).max(1000).default(1) })
  .strict();

export async function GET(request: Request) {
  const guard = await guardAdmin(request, "admin.read");
  if (!guard.ok) return guard.response;
  const parsed = params.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success)
    return adminReply({ error: "Invalid sales lead page." }, 400);
  try {
    return adminReply({
      ok: true,
      ...(await listSalesLeads(parsed.data.page)),
    });
  } catch (error) {
    // The code only: a driver message can quote a lead's contact details.
    console.error("[admin] sales leads failed", databaseFailureCode(error));
    return adminReply(
      { error: "Sales leads are temporarily unavailable." },
      503,
    );
  }
}
