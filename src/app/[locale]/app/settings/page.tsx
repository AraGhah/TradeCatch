import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PLAN_PRICES, formatPlanPrice } from "@/lib/plans";
import { orgHasFeature } from "@/product/saas/entitlements";
import {
  describePlan,
  effectiveReceptionistMode,
  settingsCapabilitiesFor,
} from "@/product/saas/plan-catalog";
import { planDisplayName } from "@/lib/plan-names";
import { requireTenantContext } from "@/product/saas/tenant";
import { ApiKeyCreateButton } from "@/components/app/ApiKeyCreateButton";
import { BusinessFeaturesForm } from "@/components/app/BusinessFeaturesForm";
import { SettingsIntegrationsForm } from "@/components/app/SettingsIntegrationsForm";
import { getGrowthStore } from "@/product/growth";
import { GmailSettings } from "@/components/app/GmailSettings";
import { asNotice } from "@/product/gmail/http";
import {
  gmailConfigured,
  gmailPushConfigured,
  gmailWatchActive,
  readGmailEnv,
} from "@/product/gmail/oauth";
import { getGmailStore } from "@/product/gmail/runtime";

type HubHref =
  | "/app/receptionist"
  | "/app/calls/settings"
  | "/app/settings/notifications"
  | "/app/automations"
  | "/app/settings/calendar"
  | "/app/settings/sms-receptionist"
  | "/app/website-services"
  | "/app/settings/security"
  | "/app/receptionist/privacy"
  | "/app/test-center"
  | "/app/onboarding"
  | "/app/help";

export default async function AppSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ gmail?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("app.settings");

  const auth = await requireTenantContext();
  if (!auth.ok) return null;

  const { organization } = auth.ctx;
  const settings = await getGrowthStore().getOrgSettings(organization.id);
  const appointments = orgHasFeature(organization.plan, "APPOINTMENT_BOOKING");
  const plan = describePlan(organization.plan);
  const settingsCapabilities = settingsCapabilitiesFor(organization.plan);
  const gmailAccount = await getGmailStore()
    .getAccount(organization.id, auth.ctx.user.id)
    .catch(() => null);
  const gmailEnv = readGmailEnv();

  // Where each part of the business is set up. Appointments appear only on Professional.
  const hub: { href: HubHref; key: string }[] = [
    { href: "/app/receptionist", key: "receptionist" },
    { href: "/app/calls/settings", key: "phone" },
    { href: "/app/settings/notifications", key: "alerts" },
    { href: "/app/automations", key: "followUps" },
    { href: "/app/settings/sms-receptionist", key: "contacts" },
    ...(appointments
      ? [{ href: "/app/settings/calendar" as const, key: "calendar" }]
      : []),
    { href: "/app/website-services", key: "website" },
    { href: "/app/settings/security", key: "security" },
    { href: "/app/receptionist/privacy", key: "privacy" },
    { href: "/app/test-center", key: "test" },
    { href: "/app/onboarding", key: "checklist" },
    { href: "/app/help", key: "help" },
  ];

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="font-heading text-2xl font-extrabold text-navy">
          {t("headline")}
        </h1>
        <p className="mt-2 max-w-2xl text-navy/70">{t("intro")}</p>
      </header>

      <GmailSettings
        configured={gmailConfigured(gmailEnv)}
        status={gmailAccount?.status || "not_connected"}
        email={gmailAccount?.email || null}
        lastError={gmailAccount?.lastError || null}
        lastSyncAt={gmailAccount?.lastSyncAt || null}
        pushConfigured={gmailPushConfigured(gmailEnv)}
        pushEnabled={gmailWatchActive(gmailAccount, gmailEnv)}
        notice={asNotice(query.gmail)}
      />

      <section className="rounded-xl border border-navy/10 bg-white p-5 shadow-[0_1px_2px_rgb(12_20_30/0.04)] sm:p-6">
        <h2 className="text-sm font-semibold uppercase tracking-[0.06em] text-navy/50">
          {t("plan")}
        </h2>
        <p className="mt-2 text-lg font-semibold text-navy">{plan.name}</p>
        <p className="mt-1 text-sm text-navy/70">
          {plan.price
            ? t("planMonthly", {
                amount: formatPlanPrice(plan.price.monthly, locale),
              })
            : t("planLegacyPrice")}
        </p>
        <p className="mt-1 text-sm text-navy/70">
          {organization.name} · {auth.ctx.user.email}
        </p>
        {organization.city || organization.industry ? (
          <p className="mt-1 text-sm text-navy/70">
            {[organization.industry, organization.city].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Link href="/billing" className="font-semibold text-navy underline">
            {t("planBilling")}
          </Link>
          <Link
            href="/app/settings/account"
            className="font-semibold text-navy underline"
          >
            {t("planAccount")}
          </Link>
        </p>
        {!appointments ? (
          <p className="mt-3 text-sm text-navy/70">
            {t("planProfessionalNote", {
              amount: formatPlanPrice(PLAN_PRICES.professional.monthly, locale),
            })}
          </p>
        ) : null}
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-[0.06em] text-navy/50">
          {t("hubTitle")}
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {hub.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="block min-h-11 rounded-md border border-navy/10 bg-white px-4 py-3 hover:bg-navy/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
              >
                <span className="block text-sm font-semibold text-navy">
                  {t(`hub.${item.key}.title`)}
                </span>
                <span className="mt-1 block text-sm text-navy/70">
                  {t(`hub.${item.key}.body`)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-navy/10 bg-white p-5 shadow-[0_1px_2px_rgb(12_20_30/0.04)] sm:p-6">
        <BusinessFeaturesForm
          organizationId={organization.id}
          initial={organization.features}
          capabilities={settingsCapabilities}
          planName={plan.name}
          upgradePlanName={
            settingsCapabilities.liveTransferPlan
              ? planDisplayName(settingsCapabilities.liveTransferPlan)
              : null
          }
          receptionistMode={effectiveReceptionistMode(
            organization.plan,
            organization.features.receptionistMode,
          )}
          canEdit={
            auth.ctx.membership.role === "owner" ||
            auth.ctx.membership.role === "admin" ||
            auth.ctx.isPlatformAdmin
          }
        />
      </section>

      <section className="rounded-xl border border-navy/10 bg-white p-5 shadow-[0_1px_2px_rgb(12_20_30/0.04)] sm:p-6">
        <h2 className="text-sm font-semibold uppercase tracking-[0.06em] text-navy/50">
          {t("integrations")}
        </h2>
        <p className="mt-2 text-sm text-navy/70">{t("integrationsIntro")}</p>
        <SettingsIntegrationsForm
          initialNotifyEmail={settings.notifyEmail}
          initialGoogleReviewUrl={settings.googleReviewUrl}
          initialCrmWebhookUrl={settings.crmWebhookUrl}
          reviewRequestsEnabled={orgHasFeature(
            organization.plan,
            "REVIEW_AUTOMATION",
          )}
          crmEnabled={orgHasFeature(organization.plan, "CRM_INTEGRATION_LIMITED")}
        />
      </section>

      {orgHasFeature(organization.plan, "WEBSITE_LEAD_CAPTURE") ? (
        <details className="rounded-xl border border-navy/10 bg-white p-5 shadow-[0_1px_2px_rgb(12_20_30/0.04)] sm:p-6">
          <summary className="-my-2.5 cursor-pointer py-2.5 text-sm font-semibold text-navy">
            {t("apiKeyTitle")}
          </summary>
          <p className="mt-2 text-sm text-navy/70">{t("apiKeyIntro")}</p>
          <ApiKeyCreateButton />
        </details>
      ) : null}
    </div>
  );
}
