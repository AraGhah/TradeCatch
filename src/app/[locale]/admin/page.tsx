import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AdminDemoBusinesses } from "@/components/admin/AdminDemoBusinesses";
import { AdminOverviewPanel } from "@/components/admin/console/OverviewPanel";
import { Panel } from "@/components/admin/console/ui";
import { AdminSystemAlerts } from "@/components/admin/AdminSystemAlerts";
import { MonthChart, StatGrid } from "@/components/admin/PlatformWidgets";
import { RetryNotice } from "@/components/admin/RetryNotice";
import { SkeletonTiles } from "@/components/ui/Skeleton";
import { Link } from "@/i18n/navigation";
import { loadPlatformSnapshot } from "@/product/admin/platform-snapshot";

export const dynamic = "force-dynamic";

/** The usage figures the live overview API does not cover. */
async function PlatformUsage() {
  const t = await getTranslations("admin.platform");
  const snapshot = await loadPlatformSnapshot().catch((error: unknown) => {
    console.error("[admin] platform snapshot failed", error instanceof Error ? error.name : "unknown");
    return null;
  });
  if (!snapshot) return <RetryNotice />;

  return (
    <>
      <StatGrid
        items={[
          { label: t("ai"), value: String(snapshot.aiCompleted) },
          { label: t("leads"), value: String(snapshot.leads) },
          { label: t("appointments"), value: String(snapshot.appointments) },
          { label: t("signups"), value: String(snapshot.signups30d) },
          { label: t("cancellations"), value: String(snapshot.cancellations30d) },
        ]}
      />
      <Panel title={t("analyticsHeadline")}>
        <MonthChart
          rows={snapshot.series}
          monthLabel={t("chartMonth")}
          signupsLabel={t("seriesSignups")}
          cancellationsLabel={t("seriesCancellations")}
        />
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t("recent")}>
          {snapshot.recent.length === 0 ? (
            <p className="text-sm text-navy/70">{t("recentEmpty")}</p>
          ) : (
            <ul className="divide-y divide-navy/10 text-sm">
              {snapshot.recent.map((item) => (
                <li
                  key={`${item.kind}-${item.id}-${item.at}`}
                  className="flex justify-between gap-3 py-2.5"
                >
                  <Link
                    href={{
                      pathname: "/admin/businesses/[id]",
                      params: { id: item.id },
                    }}
                    className="min-w-0 break-words font-semibold text-navy underline"
                  >
                    {item.name}
                  </Link>
                  <span className="shrink-0 text-navy/70">
                    {item.kind === "registration"
                      ? t("registration")
                      : t("cancellation")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t("health")}>
          <div className="flex flex-col gap-2 text-sm text-navy">
            {snapshot.health ? (
              <p>
                {snapshot.health.overall} · p50 ≤{snapshot.health.p50Ms} ms · p95 ≤
                {snapshot.health.p95Ms} ms · {snapshot.health.serverErrors} ·{" "}
                {snapshot.health.openIncidents}
              </p>
            ) : (
              <p className="text-navy/70">{t("healthEmpty")}</p>
            )}
            <p className="text-navy/70">
              {snapshot.stripeConfigured ? t("stripeOn") : t("stripeOff")}
            </p>
          </div>
        </Panel>
      </div>
    </>
  );
}

export default async function AdminHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className="flex flex-col gap-6">
      {/* The headline figures (customers, subscriptions, MRR, failed payments, calls,
          alerts) come from the live admin API. The figures below them are read
          here and streamed in, so a slow database does not hold the page back. */}
      <AdminOverviewPanel />
      <Suspense fallback={<SkeletonTiles count={6} />}>
        <PlatformUsage />
      </Suspense>
      <AdminSystemAlerts />
      <AdminDemoBusinesses />
    </div>
  );
}
