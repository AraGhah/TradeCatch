import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireTenantContext } from "@/product/saas/tenant";
import { orgHasFeature } from "@/product/saas/entitlements";
import { defaultProfileSettings } from "@/product/receptionist/profile";
import { effectiveHours } from "@/product/business-hours/service";
import { getMissedCallReadStore } from "@/product/missed-call/runtime";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import {
  buildPhoneSettingsView,
  parsePhoneSettings,
} from "@/product/telephony/phone-settings";
import { PhoneSettingsForm } from "@/components/app/PhoneSettingsForm";
import { PhoneConnectionPanel } from "@/components/app/phone-setup/PhoneConnectionPanel";
import { phoneSetupDeps } from "@/product/phone-setup/runtime";
import { loadPhoneSetupView } from "@/product/phone-setup/service";
import { APP_CARD } from "@/components/app/card-classes";
import { BusinessHoursForm } from "@/components/app/coverage/BusinessHoursForm";
import { AiCallHandlingSection } from "@/components/app/AiCallHandlingSection";
import { buildAiCallHandlingView } from "@/product/telephony/ai-call-handling-service";
import { livekitHandoffReady } from "@/product/telephony/livekit-handoff";
import { allows } from "@/product/security/permissions";

const loadClient = async (id: string | null) =>
  id
    ? getMissedCallReadStore()
        .getClient(id)
        .catch(() => null)
    : null;

export default async function PhoneSettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("app.phoneSettings");
  const coverage = await getTranslations("app.coverage");
  const auth = await requireTenantContext();
  if (!auth.ok) return null;

  if (!orgHasFeature(auth.ctx.organization.plan, "MISSED_CALL_RECOVERY")) {
    return <p className="text-navy/70">{t("entitlement")}</p>;
  }

  const { organization, membership } = auth.ctx;
  const runtime = getReceptionistRuntime();
  const profile = await runtime.profileStore.getProfile(organization.id);
  const settings = profile?.settings ?? defaultProfileSettings();
  const phone = parsePhoneSettings(settings.phoneSettings);
  const view = buildPhoneSettingsView({
    organizationId: organization.id,
    activated: profile?.activated ?? false,
    profilePhoneE164: profile?.phoneNumberE164,
    callHandlingMode: settings.callHandlingMode,
    defaultLanguage: settings.defaultLanguage,
    businessHours: settings.businessHours,
    receptionistName: settings.receptionistName,
    phone,
  });
  const aiCallHandling = buildAiCallHandlingView({
    ...effectiveHours({
      settings,
      client: await loadClient(organization.missedCallClientId),
      organizationTimezone: organization.timezone,
    }),
    plan: organization.plan,
    activated: profile?.activated ?? false,
    tradecatchNumberE164: phone.tradecatchNumberE164 || profile?.phoneNumberE164,
    phone,
    canEdit: allows(membership.role, "manage_settings", false),
    livekitHandoffReady: livekitHandoffReady(),
    transferTargets: [
      settings.emergencyTransferE164,
      settings.fallbackTransferE164,
      settings.transferSettings?.primaryTransferE164,
      settings.transferSettings?.secondaryTransferE164,
      ...(settings.transferSettings?.additionalTransferE164s ?? []),
      phone.humanTransferE164,
      phone.backupTransferE164,
      ...settings.routing.map((r) => r.phoneE164),
    ],
  });

  // The rest of this page must keep working if the setup record cannot be read.
  const phoneSetup = await loadPhoneSetupView(phoneSetupDeps(), organization, {
    canEdit: allows(membership.role, "manage_settings", false),
  }).catch((error: unknown) => {
    console.error("[phone-setup] load failed", error instanceof Error ? error.message : "unknown");
    return null;
  });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-navy/70">
          <Link href="/app/calls" className="hover:underline">
            {t("backToCalls")}
          </Link>
        </p>
        <h1 className="mt-2 font-heading text-2xl font-extrabold text-navy">
          {t("headline")}
        </h1>
        <p className="mt-2 text-navy/70">{t("intro")}</p>
      </header>
      {phoneSetup ? (
        <PhoneConnectionPanel organizationId={organization.id} initial={phoneSetup} />
      ) : (
        <p role="alert" className="text-sm text-red-700">
          {t("setupUnavailable")}
        </p>
      )}
      {/* Nothing to fine-tune or test before a setup is chosen. Applying one
          changes these fields, so the form restarts from them. */}
      {phoneSetup && !phoneSetup.current.method ? (
        <section id="business-hours" className={`${APP_CARD} p-5`}>
          <h2 className="mb-4 text-lg font-semibold text-navy">{coverage("hours.title")}</h2>
          <BusinessHoursForm
            organizationId={organization.id}
            initial={aiCallHandling.businessHours}
            timezone={aiCallHandling.timezone}
            readOnly={!aiCallHandling.canEdit}
          />
        </section>
      ) : (
        <AiCallHandlingSection
          key={phoneSetup?.version ?? 0}
          organizationId={organization.id}
          initial={aiCallHandling}
        />
      )}
      <PhoneSettingsForm
        organizationId={organization.id}
        initial={view}
        readOnly={membership.role === "member"}
      />
    </div>
  );
}
