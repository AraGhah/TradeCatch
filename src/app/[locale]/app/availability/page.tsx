import { getTranslations, setRequestLocale } from "next-intl/server";
import { AiCallHandlingSection } from "@/components/app/AiCallHandlingSection";
import { APP_CARD } from "@/components/app/card-classes";
import { BusinessHoursForm } from "@/components/app/coverage/BusinessHoursForm";
import { Link } from "@/i18n/navigation";
import { phoneSetupDeps } from "@/product/phone-setup/runtime";
import { loadPhoneSetupView } from "@/product/phone-setup/service";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import { orgHasFeature } from "@/product/saas/entitlements";
import { requireTenantContext } from "@/product/saas/tenant";
import { allows } from "@/product/security/permissions";
import { loadAiCallHandlingView } from "@/product/telephony/ai-call-handling-view";

export default async function AvailabilityPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("app.availability");
  const coverage = await getTranslations("app.coverage");
  const auth = await requireTenantContext();
  if (!auth.ok) return null;

  const { organization, membership } = auth.ctx;
  if (!orgHasFeature(organization.plan, "MISSED_CALL_RECOVERY")) {
    return <p className="text-navy/70">{t("entitlement")}</p>;
  }

  const profile = await getReceptionistRuntime().profileStore.getProfile(organization.id);
  const view = await loadAiCallHandlingView(organization, membership, profile);
  // If the setup record cannot be read, the controls are still usable.
  const phoneSetup = await loadPhoneSetupView(phoneSetupDeps(), organization, {
    canEdit: allows(membership.role, "manage_settings", false),
  }).catch((error: unknown) => {
    console.error("[phone-setup] load failed", error instanceof Error ? error.message : "unknown");
    return null;
  });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-heading text-2xl font-extrabold text-navy">{t("headline")}</h1>
        <p className="mt-2 text-navy/70">{t("intro")}</p>
      </header>
      {phoneSetup && !phoneSetup.current.method ? (
        <>
          <p className={`${APP_CARD} p-5 text-sm text-navy`}>
            {t("setupFirst")}{" "}
            <Link href="/app/calls/settings" className="font-semibold underline underline-offset-2">
              {t("setupLink")}
            </Link>
          </p>
          <section id="business-hours" className={`${APP_CARD} p-5`}>
            <h2 className="mb-4 text-lg font-semibold text-navy">{coverage("hours.title")}</h2>
            <BusinessHoursForm
              organizationId={organization.id}
              initial={view.businessHours}
              timezone={view.timezone}
              readOnly={!view.canEdit}
            />
          </section>
        </>
      ) : (
        <AiCallHandlingSection
          key={phoneSetup?.version ?? 0}
          organizationId={organization.id}
          initial={view}
          focused
        />
      )}
    </div>
  );
}
