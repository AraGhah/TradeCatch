import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readJsonBounded } from "@/lib/request-body";
import { defaultProfileSettings } from "@/product/receptionist/profile";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import { getSaasStore } from "@/product/saas/runtime";
import { allows } from "@/product/security/permissions";
import { normalizeContactE164 } from "@/product/telephony/phone-settings";
import { authorizeBusinessMemberOrAdmin } from "../_shared";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const list = z.array(z.string().trim().min(1).max(80)).max(40);

const schema = z
  .object({
    name: z.string().trim().min(2).max(120),
    industry: z.string().trim().max(60),
    services: list,
    serviceAreas: list,
    languages: z
      .array(z.enum(["fr", "en"]))
      .min(1)
      .max(2),
    phone: z
      .string()
      .trim()
      .max(32)
      .transform((value, ctx) => {
        if (!value) return null;
        const e164 = normalizeContactE164(value);
        if (e164) return e164;
        ctx.addIssue({ code: "custom", message: "invalid_phone" });
        return z.NEVER;
      }),
  })
  .strict();

/** The first onboarding step: who the business is and what it does. */
export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const access = await authorizeBusinessMemberOrAdmin(request, id);
  if (!access.ok) return access.response;
  if (!allows(access.role, "manage_settings", access.via === "admin")) {
    return NextResponse.json(
      {
        error: "Only an owner or admin can change the business.",
        code: "forbidden",
      },
      { status: 403 },
    );
  }
  const parsed = schema.safeParse(
    await readJsonBounded(request).catch(() => undefined),
  );
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Check the highlighted fields.",
        code: "invalid",
        issues: parsed.error.issues.map((i) => ({
          field: String(i.path[0] ?? ""),
          code: "invalid",
        })),
      },
      { status: 400 },
    );
  }
  const { name, industry, services, serviceAreas, languages, phone } =
    parsed.data;
  await getSaasStore().updateOrganization(id, {
    name,
    industry: industry || null,
    phoneE164: phone,
    serviceArea: serviceAreas.join(", ").slice(0, 240),
  });
  const runtime = getReceptionistRuntime();
  const settings =
    (await runtime.profileStore.getProfile(id))?.settings ??
    defaultProfileSettings();
  await runtime.profileStore.saveSettings(
    id,
    {
      ...settings,
      languages,
      defaultLanguage: languages.includes(settings.defaultLanguage)
        ? settings.defaultLanguage
        : languages[0]!,
      knowledge: {
        ...settings.knowledge,
        companyName: name,
        industry: industry || undefined,
        services,
        serviceAreas,
      },
    },
    access.userEmail,
  );
  await runtime.refresh(true);
  return NextResponse.json({ ok: true });
}
