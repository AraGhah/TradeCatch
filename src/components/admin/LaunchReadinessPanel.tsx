"use client";

import { useAdminData } from "./console/api";
import {
  Badge,
  DataState,
  Notice,
  PageHeader,
  card,
  statusTone,
  statusWords,
  formatDateTime,
  useLoadErrorText,
  useLocaleTag,
  type Tone,
} from "./console/ui";

type Check = {
  component: string;
  status: string;
  stage: string;
  detail: string;
  deferred: boolean;
  lastVerifiedAt: string | null;
  actions: string[];
};

const STAGE_TONE: Record<string, Tone> = {
  not_configured: "neutral",
  pending_verification: "warn",
  configured: "warn",
  connected: "info",
  operational: "info",
  production_verified: "good",
  needs_attention: "warn",
  failed: "bad",
};

export function LaunchReadinessPanel() {
  const loadError = useLoadErrorText();
  const { data, error, loading, refresh, updatedAt } = useAdminData<{
    overall?: string;
    environment?: { name: string; production: boolean; detail: string };
    checks?: Check[];
  }>("/api/admin/launch-readiness");
  const locale = useLocaleTag();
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
        <p
          role="status"
          className="flex flex-wrap items-center gap-2 text-sm font-medium text-navy"
        >
          Overall
          <Badge tone={statusTone(data?.overall)}>
            {statusWords(data?.overall || "No status yet")}
          </Badge>
        </p>
        {data?.environment && !data.environment.production ? (
          <Notice tone="warn">{data.environment.detail}</Notice>
        ) : null}
        <ul className="grid gap-3 md:grid-cols-2">
          {checks.map((check) => (
            <li
              key={check.component}
              className={`${card} flex flex-col items-start gap-2 text-sm`}
            >
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-navy">
                  {statusWords(check.component)}
                </p>
                <div className="flex flex-wrap gap-1">
                  {check.deferred ? <Badge tone="info">deferred</Badge> : null}
                  <Badge tone={STAGE_TONE[check.stage] ?? "neutral"}>
                    {statusWords(check.stage)}
                  </Badge>
                </div>
              </div>
              <p className="text-navy/70">{check.detail}</p>
              <p className="text-xs text-navy/70">
                Last verified:{" "}
                {check.lastVerifiedAt
                  ? formatDateTime(check.lastVerifiedAt, locale)
                  : "never"}
              </p>
              {check.actions.length > 0 ? (
                <div>
                  <p className="font-medium text-navy">To do</p>
                  <ul className="list-disc pl-5 text-navy/70">
                    {check.actions.map((action) => (
                      <li key={action} className="break-words">
                        {action}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </DataState>
    </div>
  );
}
