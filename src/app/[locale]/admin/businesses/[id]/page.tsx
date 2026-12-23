import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BusinessControls } from "@/components/admin/BusinessControls";
import { BusinessProfile } from "@/components/admin/console/BusinessProfile";
import { PageHeader, Panel } from "@/components/admin/console/ui";
import { StatGrid } from "@/components/admin/PlatformWidgets";
import { RetryNotice } from "@/components/admin/RetryNotice";
import { Link } from "@/i18n/navigation";
import { loadPlatformSnapshot } from "@/product/admin/platform-snapshot";
import { ReceptionistSettingsForm } from "@/components/app/ReceptionistSettingsForm";
import { getMissedCallReadStore } from "@/product/missed-call/runtime";
import { voiceCapabilitiesForPlan } from "@/product/receptionist/plan-limits";
import { defaultProfileSettings } from "@/product/receptionist/profile";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import { loadPrivacySettings } from "@/product/privacy/runtime";
import { getSaasStore } from "@/product/saas/runtime";

export const dynamic = "force-dynamic";

export default async function AdminBusinessPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin.platform");
  const tr = await getTranslations("app.receptionist");
  const store = getSaasStore();
  const org = await store.getOrganization(id);
  if (!org) notFound();
  const members = await store.listMembershipsForOrganization(id);
  const users = await store.listUsers(members.map((member) => member.userId));
  const byId = new Map(users.map((user) => [user.id, user]));
  // Null means "could not be read", which the page says; it is not the same as zero or off.
  const snapshot = await loadPlatformSnapshot().catch((error: unknown) => {
    console.error("[admin] business usage failed", error instanceof Error ? error.name : "unknown");
    return null;
  });
  const usage = snapshot?.rows.find((row) => row.id === id);
  let recording: boolean | null;
  try {
    recording = (await loadPrivacySettings(id)).callRecordingEnabled;
  } catch {
    recording = null;
  }

  // The receptionist profile needs the linked phone client (hours, timezone).
  let client = null;
  if (org.missedCallClientId) {
    try {
      client = await getMissedCallReadStore().getClient(org.missedCallClientId);
    } catch {
      client = null;
    }
  }
  const profile = client
    ? await getReceptionistRuntime().profileStore.getProfile(id)
    : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={org.name} intro={t("noPassword")} />
      <Panel title={t("profile")}>
        {recording === null ? (
          <RetryNotice />
        ) : (
          <p className="text-sm text-navy">{recording ? t("recordingOn") : t("recordingOff")}</p>
        )}
        <Link href="/admin/support" className="w-fit text-sm text-navy underline">
          {t("supportLink")}
        </Link>
      </Panel>
      <BusinessProfile organizationId={org.id} />
      {snapshot ? (
        <StatGrid
          items={[
            { label: t("leads"), value: String(usage?.leads ?? 0) },
            { label: t("calls"), value: String(usage?.calls ?? 0) },
            { label: t("appointments"), value: String(usage?.appointments ?? 0) },
          ]}
        />
      ) : (
        <RetryNotice />
      )}
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-bold text-navy">{tr("headline")}</h2>
        {client ? (
          <ReceptionistSettingsForm
            organizationId={org.id}
            readOnly={false}
            initial={profile?.settings ?? defaultProfileSettings()}
            defaultHours={client.businessHours}
            voiceCapabilities={voiceCapabilitiesForPlan(org.plan)}
          />
        ) : (
          <p className="rounded-xl border border-navy/10 bg-white px-5 py-4 text-sm text-navy/80">
            {tr("notLinked")}
          </p>
        )}
      </section>
      <BusinessControls
        organizationId={org.id}
        status={org.status}
        members={members.map((member) => ({
          userId: member.userId,
          name: byId.get(member.userId)?.name ?? "",
          email: byId.get(member.userId)?.email ?? "",
          role: member.role,
        }))}
      />
    </div>
  );
}
