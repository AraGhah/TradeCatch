import { getTranslations, setRequestLocale } from "next-intl/server";
import { Field, FilterBar, PageHeader, Panel } from "@/components/admin/console/ui";
import { MonthChart, StatGrid } from "@/components/admin/PlatformWidgets";
import { RetryNotice } from "@/components/admin/RetryNotice";
import { formatPlanMoney } from "@/lib/plans";
import { buildPlatformStats, filterPlatformRows } from "@/product/admin/platform-stats";
import { loadPlatformSnapshot } from "@/product/admin/platform-snapshot";

export const dynamic = "force-dynamic";

// A plain string: a server page cannot read constants out of a client module (console/ui).
const INPUT =
  "w-full min-h-10 rounded-md border border-navy/20 bg-white px-3 py-2 text-sm text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/60";

export default async function AdminAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ business?: string; from?: string; to?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("admin.platform");
  const snapshot = await loadPlatformSnapshot().catch((error: unknown) => {
    console.error("[admin] analytics snapshot failed", error instanceof Error ? error.name : "unknown");
    return null;
  });
  if (!snapshot) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title={t("analyticsHeadline")} />
        <RetryNotice />
      </div>
    );
  }
  const rows = filterPlatformRows(snapshot.rows, {
    businessId: query.business,
    from: query.from,
    to: query.to,
  });
  const usage = {
    leadsByClient: Object.fromEntries(rows.flatMap((row) => row.missedCallClientId ? [[row.missedCallClientId, row.leads]] : [])),
    callsByClient: Object.fromEntries(rows.flatMap((row) => row.missedCallClientId ? [[row.missedCallClientId, row.calls]] : [])),
    completedCallsByClient: Object.fromEntries(rows.flatMap((row) => row.missedCallClientId ? [[row.missedCallClientId, row.completedCalls]] : [])),
    appointmentsByOrg: Object.fromEntries(rows.map((row) => [row.id, row.appointments])),
  };
  const stats = buildPlatformStats(rows, usage);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("analyticsHeadline")} />
      <form method="get">
        <FilterBar>
          <Field label={t("businesses")} htmlFor="an-business">
            <select id="an-business" name="business" defaultValue={query.business ?? ""} className={INPUT}>
              <option value="">{t("all")}</option>
              {snapshot.rows.map((row) => (
                <option key={row.id} value={row.id}>{row.name}</option>
              ))}
            </select>
          </Field>
          <Field label={t("filterFrom")} htmlFor="an-from">
            <input id="an-from" type="date" name="from" defaultValue={query.from ?? ""} className={INPUT} />
          </Field>
          <Field label={t("filterTo")} htmlFor="an-to">
            <input id="an-to" type="date" name="to" defaultValue={query.to ?? ""} className={INPUT} />
          </Field>
          <div className="flex items-end">
            <button type="submit" className="min-h-10 rounded-md bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/60 focus-visible:ring-offset-2">{t("filter")}</button>
          </div>
        </FilterBar>
      </form>
      <StatGrid
        items={[
          { label: t("mrr"), value: formatPlanMoney(stats.mrr, locale) },
          { label: t("churn"), value: `${Math.round(stats.churnRate * 1000) / 10}%` },
          { label: t("growthShare"), value: `${Math.round(stats.growthShare * 1000) / 10}%` },
          { label: t("ai"), value: String(stats.aiCompleted) },
          { label: t("leads"), value: String(stats.leads) },
          { label: t("appointments"), value: String(stats.appointments) },
        ]}
      />
      <Panel title={`${t("seriesSignups")} / ${t("seriesCancellations")}`}>
        <MonthChart rows={stats.series} monthLabel={t("chartMonth")} signupsLabel={t("seriesSignups")} cancellationsLabel={t("seriesCancellations")} />
      </Panel>
    </div>
  );
}
