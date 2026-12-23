"use client";

import { useAdminData } from "./console/api";
import {
  Badge,
  DataState,
  PageHeader,
  card,
  statusTone,
  statusWords,
  useLoadErrorText,
} from "./console/ui";

type Check = { component: string; status: string; detail: string };

export function LaunchReadinessPanel() {
  const loadError = useLoadErrorText();
  const { data, error, loading, refresh, updatedAt } = useAdminData<{
    overall?: string;
    checks?: Check[];
  }>("/api/admin/launch-readiness");
  const checks = data?.checks ?? [];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Launch readiness"
        intro="A staging test does not mark production phone, receptionist, or billing as ready. Real customer traffic stays off while a critical check needs attention or has failed."
        onRefresh={refresh}
        loading={loading}
        updatedAt={updatedAt}
      />
      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        empty={checks.length === 0}
        emptyText="No launch checks have been reported yet."
        onRetry={refresh}
        errorText={loadError(error, "Launch readiness could not be loaded.")}
        loadingLabel="Checking launch readiness…"
      >
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm font-medium text-navy">
          Overall
          <Badge tone={statusTone(data?.overall)}>{statusWords(data?.overall || "No status yet")}</Badge>
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {checks.map((check) => (
            <li key={check.component} className={`${card} flex flex-col items-start gap-2 text-sm`}>
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-navy">{statusWords(check.component)}</p>
                <Badge tone={statusTone(check.status)}>{statusWords(check.status)}</Badge>
              </div>
              <p className="text-navy/70">{check.detail}</p>
            </li>
          ))}
        </ul>
      </DataState>
    </div>
  );
}
