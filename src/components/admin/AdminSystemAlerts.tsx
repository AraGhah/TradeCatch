"use client";

import { useTranslations } from "next-intl";
import { useAdminData } from "./console/api";
import {
  Badge,
  DataState,
  Panel,
  formatDateTime,
  statusTone,
  useErrorText,
  useLocaleTag,
} from "./console/ui";

type Alert = { id: string; component: string; severity: string; message: string; correlationId: string; createdAt: string };

export function AdminSystemAlerts() {
  const t = useTranslations("app.alerts");
  const locale = useLocaleTag();
  const errorText = useErrorText();
  const { data, error, loading, refresh } = useAdminData<{ alerts?: Alert[] }>("/api/admin/system-alerts");
  const alerts = data?.alerts ?? [];

  return (
    <Panel title={t("adminTitle")}>
      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        empty={alerts.length === 0}
        emptyText={t("adminEmpty")}
        onRetry={refresh}
        errorText={errorText(error)}
      >
        <ul className="divide-y divide-navy/10 text-sm text-navy">
          {alerts.map((alert) => (
            <li key={alert.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusTone(alert.severity)}>{alert.severity}</Badge>
                <span className="text-xs text-navy/70">{alert.component}</span>
              </div>
              <p className="break-words font-medium">{alert.message}</p>
              <p className="break-all text-xs text-navy/70">{alert.correlationId} · {formatDateTime(alert.createdAt, locale)}</p>
            </li>
          ))}
        </ul>
      </DataState>
    </Panel>
  );
}
