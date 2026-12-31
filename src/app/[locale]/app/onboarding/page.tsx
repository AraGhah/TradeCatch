import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireTenantContext } from "@/product/saas/tenant";
import { getGrowthStore } from "@/product/growth";
import { OnboardingWizard } from "@/components/app/OnboardingWizard";
import { OnboardingWebsiteOffer } from "@/components/app/OnboardingWebsiteOffer";
import { canManageBilling } from "@/product/saas/billing-access";
import { phoneSetupDeps } from "@/product/phone-setup/runtime";
import { loadPhoneSetupView } from "@/product/phone-setup/service";
import { allows } from "@/product/security/permissions";
import { orgHasFeature } from "@/product/saas/entitlements";
import { effectiveHours } from "@/product/business-hours/service";
import { getMissedCallReadStore } from "@/product/missed-call/runtime";
import { defaultProfileSettings } from "@/product/receptionist/profile";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import { prettyPhone } from "@/lib/pretty-phone";

const loadClient = async (id: string | null) =>
  id
    ? getMissedCallReadStore()
        .getClient(id)
        .catch(() => null)
    : null;

export default async function AppOnboardingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("app");

  const auth = await requireTenantContext();
  if (!auth.ok) return null;

  const settings = await getGrowthStore().getOrgSettings(
    auth.ctx.organization.id,
  );

  const phoneSetup = await loadPhoneSetupView(phoneSetupDeps(), auth.ctx.organization, {
    canEdit: allows(auth.ctx.membership.role, "manage_settings", false),
  }).catch((error: unknown) => {
    console.error("[phone-setup] load failed", error instanceof Error ? error.message : "unknown");
    return null;
  });

  const { organization } = auth.ctx;
  const profile =
    (await getReceptionistRuntime().profileStore.getProfile(organization.id))?.settings ??
    defaultProfileSettings();
  const { businessHours, timezone } = effectiveHours({
    settings: profile,
    client: await loadClient(organization.missedCallClientId),
    organizationTimezone: organization.timezone,
  });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-heading text-2xl font-extrabold text-navy">
          {t("onboarding.headline")}
        </h1>
        <p className="mt-2 text-navy/70">{t("onboarding.intro")}</p>
      </header>

      <OnboardingWizard
        organizationId={auth.ctx.organization.id}
        business={{
          name: organization.name,
          industry: organization.industry ?? "",
          phone: prettyPhone(organization.phoneE164),
          services: profile.knowledge.services,
          serviceAreas: profile.knowledge.serviceAreas.length
            ? profile.knowledge.serviceAreas
            : [organization.serviceArea].filter(Boolean),
          languages: profile.languages,
        }}
        hours={{ businessHours, timezone }}
        phoneSetup={phoneSetup}
        initialNotifyEmail={settings.notifyEmail}
        initialGoogleReviewUrl={settings.googleReviewUrl}
        reviewsIncluded={orgHasFeature(
          auth.ctx.organization.plan,
          "REVIEW_AUTOMATION",
        )}
        alreadyComplete={Boolean(settings.onboardingCompletedAt)}
      />

      {/* Optional and separate from the subscription: it only records a request. */}
      {canManageBilling(auth.ctx.membership.role) ? (
        <OnboardingWebsiteOffer
          defaults={{
            businessName: auth.ctx.organization.name,
            contactName: auth.ctx.user.name,
            contactEmail: auth.ctx.user.email,
          }}
        />
      ) : null}
    </div>
  );
}
