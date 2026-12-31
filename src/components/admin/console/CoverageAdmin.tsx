"use client";

import { useTranslations } from "next-intl";
import { AiCallHandlingSection } from "@/components/app/AiCallHandlingSection";
import { prettyPhone } from "@/components/app/phone-setup/shared";
import { planDisplayName } from "@/lib/plan-names";
import { describeHours } from "@/product/business-hours/format";
import type { AiCallHandlingView } from "@/product/telephony/ai-call-handling-service";
import { useAdminData, useAdminPermissions } from "./api";
import { Badge, DataState, Notice, card, formatDateTime, useLoadErrorText, useLocaleTag } from "./ui";

/** What a customer asked for next to what their callers really get. */
export function CoverageAdmin({ organizationId }: { organizationId: string }) {
  const t = useTranslations("app.coverage");
  const handling = useTranslations("app.aiCallHandling");
  const locale = useLocaleTag();
  const loadError = useLoadErrorText();
  const { can, known } = useAdminPermissions();
  const { data, error, loading, refresh } = useAdminData<{
    ok: true;
    aiCallHandling: AiCallHandlingView;
  }>(`/api/businesses/${encodeURIComponent(organizationId)}/ai-call-handling`);
  const view = data?.aiCallHandling;
  const none = handling("numbers.none");
  const operational = view?.status === "verified";
  const alerts = view ? [...view.issues, ...view.warnings] : [];

  return (
    <section className={`${card} flex flex-col gap-5`} aria-labelledby="admin-coverage">
      <div>
        <h2 id="admin-coverage" className="font-semibold text-navy">{t("admin.title")}</h2>
        <p className="mt-1 text-sm text-navy/70">{t("admin.intro")}</p>
      </div>
      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(view)}
        onRetry={refresh}
        errorText={loadError(error, t("admin.loadError"))}
      >
        {view ? (
          <>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-navy/70">{t("admin.requested")}</dt>
                <dd className="font-medium text-navy">{t(`modes.${view.requestedMode}.title`)}</dd>
              </div>
              <div>
                <dt className="text-navy/70">{t("admin.effective")}</dt>
                <dd className="flex flex-wrap items-center gap-2 font-medium text-navy">
                  {view.effectiveMode === "off" || view.effectiveMode === "unknown"
                    ? t(`admin.${view.effectiveMode}`)
                    : t(`modes.${view.effectiveMode}.title`)}
                  <Badge tone={operational ? "good" : "warn"}>
                    {t(operational ? "admin.verified" : "admin.unverified")}
                  </Badge>
                </dd>
              </div>
              {(
                [
                  [t("facts.plan"), view.plan ? planDisplayName(view.plan) : none],
                  [t("facts.connection"), handling(`routing.${view.routingMethod}.name`)],
                  [handling("numbers.tradecatch"), prettyPhone(view.tradecatchNumberE164) || none],
                  [t("facts.existingNumber"), prettyPhone(view.businessPhoneE164) || none],
                  [handling("numbers.contractor"), prettyPhone(view.contractorPhoneE164) || none],
                  [handling("fields.ringTimeout"), String(view.ringTimeoutSeconds)],
                  [t("hours.title"), `${describeHours(view.businessHours, locale.slice(0, 2))} (${view.timezone})`],
                  [
                    t("facts.lastTest"),
                    view.lastVerifiedAt ? formatDateTime(view.lastVerifiedAt, locale) : t("facts.never"),
                  ],
                  [
                    t("admin.upgrade"),
                    view.upgradePlan
                      ? t("admin.upgradeTo", { plan: planDisplayName(view.upgradePlan) })
                      : t("admin.upgradeNone"),
                  ],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-navy/70">{label}</dt>
                  <dd className="font-medium break-words text-navy">{value}</dd>
                </div>
              ))}
            </dl>
            {alerts.length > 0 ? (
              <Notice tone="warn">
                <ul className="m-0 list-disc space-y-1 pl-5">
                  {alerts.map((issue) => (
                    <li key={issue}>{handling(`issues.${issue}`)}</li>
                  ))}
                </ul>
              </Notice>
            ) : null}
            {known && can("business.write") ? (
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-navy underline underline-offset-2">
                  {t("admin.configure")}
                </summary>
                <div className="mt-4">
                  <AiCallHandlingSection organizationId={organizationId} initial={view} />
                </div>
              </details>
            ) : null}
          </>
        ) : null}
      </DataState>
    </section>
  );
}
