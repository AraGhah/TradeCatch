import { ownerVisibleCalls } from "@/product/receptionist/call-history";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { recordServerError } from "@/lib/api-error";
import { requireTenantContext } from "@/product/saas/tenant";
import { orgHasFeature } from "@/product/saas/entitlements";
import { ensureMissedCallReady } from "@/product/missed-call/runtime";
import { buildOverview } from "@/product/receptionist/ai-receptionist-service";
import { voiceCapabilitiesForPlan } from "@/product/receptionist/plan-limits";
import { defaultProfileSettings } from "@/product/receptionist/profile";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import { Link } from "@/i18n/navigation";
import { ReceptionistManager } from "@/components/app/ReceptionistManager";

export default async function AppReceptionistPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("app");

  const auth = await requireTenantContext();
  if (!auth.ok) return null;
  const { organization, membership } = auth.ctx;

  if (!orgHasFeature(organization.plan, "MISSED_CALL_RECOVERY")) {
    return <p className="text-navy/70">{t("receptionist.entitlement")}</p>;
  }

  let client = null;
  if (organization.missedCallClientId) {
    try {
      const { store } = await ensureMissedCallReady();
      client = await store.getClient(organization.missedCallClientId);
    } catch {
      client = null;
    }
  }

  const runtime = getReceptionistRuntime();
  let integrationError: string | undefined;
  try {
    await runtime.refresh(true);
  } catch (err) {
    await recordServerError(err, { route: "app.receptionist.page" });
    integrationError = "Receptionist runtime unavailable";
  }

  const profile = await runtime.profileStore.getProfile(organization.id);
  const calls = client
    ? ownerVisibleCalls(
        await runtime.store.listSessions({
          clientAccountId: client.id,
          limit: 200,
        }),
      )
    : [];
  const answering = runtime.configs.some(
    (c) =>
      c.id === `rc_org_${organization.id}` ||
      c.clientAccountId === client?.id,
  );

  const overview = buildOverview({
    organization,
    profile,
    client,
    calls,
    answering,
    integrationError,
  });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-heading text-2xl font-extrabold text-navy">
          {t("receptionist.headline")}
        </h1>
        <p className="mt-2 text-navy/70">{t("receptionist.intro")}</p>
        {/* The voice page exists only on plans that include a custom voice. */}
        {orgHasFeature(organization.plan, "AI_CUSTOM_VOICE") ? (
          <>
            <Link href="/app/receptionist/voice" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-navy underline">
              {t("voice.headline")}
            </Link>
            {" · "}
          </>
        ) : null}
        <Link href="/app/receptionist/fallback" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-navy underline">
          {t("monitoring.fallbackTitle")}
        </Link>
        {" · "}
        <Link href="/app/receptionist/privacy" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-navy underline">
          {t("privacy.headline")}
        </Link>
      </header>

      {!client ? (
        <p className="rounded-md border border-navy/15 bg-white px-4 py-3 text-sm text-navy/80">
          {t("receptionist.notLinked")}
        </p>
      ) : (
        <>
          {membership.role === "member" ? (
            <p className="text-sm text-navy/70">{t("receptionist.readOnly")}</p>
          ) : null}
          <ReceptionistManager
            organizationId={organization.id}
            overview={overview}
            initialSettings={profile?.settings ?? defaultProfileSettings()}
            defaultHours={client.businessHours}
            readOnly={membership.role === "member"}
            voiceCapabilities={voiceCapabilitiesForPlan(organization.plan)}
          />
        </>
      )}
    </div>
  );
}
