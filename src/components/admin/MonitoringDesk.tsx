"use client";

import { useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { BusyLabel } from "@/components/ui/Spinner";
import { LinkPendingHint } from "@/components/ui/LinkPendingHint";
import { SkeletonTiles } from "@/components/ui/Skeleton";
import { adminFetch, useAdminAction, useAdminData } from "./console/api";
import {
  Badge,
  DataState,
  DataTable,
  Notice,
  PageHeader,
  Panel,
  Tile,
  card,
  formatDateTime,
  secondaryButton,
  statusTone,
  statusWords,
  useErrorText,
  useLoadErrorText,
  useLocaleTag,
} from "./console/ui";

type ServiceCard = {
  state?: string;
  evidenceAt?: string;
  service: string;
  status: string;
  detail?: string;
  checkedAt: string;
};
type Overview = {
  overall?: string;
  services?: ServiceCard[];
  requests?: number;
  success?: number;
  clientErrors?: number;
  serverErrors?: number;
  errorRate?: number;
  /** Estimates; `latency` carries the bounds and the measured average and maximum. */
  p50Ms?: number;
  p95Ms?: number;
  latency?: {
    samples: number;
    reliable: boolean;
    avgMs: number | null;
    maxMs: number | null;
    p95: { lowerMs: number; upperMs: number | null; estimateMs: number } | null;
  };
  incidents?: {
    id: string;
    title: string;
    severity: string;
    status: string;
    service: string;
  }[];
  recentErrors?: {
    id: string;
    errorCode: string;
    service: string;
    requestId: string;
    detail?: string;
    createdAt: string;
  }[];
  jobs?: { pending: number; failed: number; dead: number; resolved: number };
  costs?: {
    estimated: boolean;
    confirmed: boolean;
    totalEstimatedCents: number;
    rows: { service: string; estimatedCents: number; simulated: boolean }[];
  };
  errors?: {
    id: string;
    errorCode: string;
    service: string;
    organizationId?: string;
    requestId: string;
    detail?: string;
  }[];
  ai?: ServiceCard;
  failedCalls?: number;
  deployments?: {
    id: string;
    version: string;
    environment: string;
    status: string;
    deployedAt: string;
  }[];
  note?: string;
};

const SERVICE_LABEL: Record<string, string> = {
  ai: "receptionist",
  ai_receptionist: "receptionist",
};

const LINKS = [
  { href: "/admin/monitoring", label: "Overview" },
  { href: "/admin/monitoring/api", label: "API" },
  { href: "/admin/monitoring/errors", label: "Errors" },
  { href: "/admin/monitoring/jobs", label: "Jobs" },
  { href: "/admin/monitoring/receptionist", label: "Receptionist" },
  { href: "/admin/monitoring/database", label: "Database" },
  { href: "/admin/monitoring/deployments", label: "Deployments" },
  { href: "/admin/monitoring/costs", label: "Costs" },
] as const;

type Section =
  | "overview"
  | "api"
  | "errors"
  | "jobs"
  | "ai"
  | "database"
  | "deployments"
  | "costs";

const ENDPOINT: Record<Section, string> = {
  overview: "/api/admin/monitoring/overview",
  api: "/api/admin/monitoring/overview",
  database: "/api/admin/monitoring/overview",
  errors: "/api/admin/monitoring/errors",
  jobs: "/api/admin/monitoring/jobs",
  ai: "/api/admin/monitoring/calls",
  costs: "/api/admin/monitoring/costs",
  deployments: "/api/admin/deployments",
};

const SIMULATIONS = [
  ["ai_timeout", "Simulate Receptionist timeout"],
  ["job_failure", "Simulate job failure"],
  ["cost_threshold", "Simulate cost threshold"],
] as const;

const serviceName = (service: string) => statusWords(SERVICE_LABEL[service] ?? service);

function ServiceCards({ data }: { data: Overview }) {
  const locale = useLocaleTag();
  return (
    <section aria-label="Services" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <article className={`${card} flex flex-col items-start gap-2`}>
        <h2 className="text-sm font-medium text-navy/70">Overall</h2>
        <Badge tone={statusTone(data.overall)}>{data.overall || "unknown"}</Badge>
      </article>
      {(data.services ?? []).map((service) => (
        <article key={service.service} className={`${card} flex flex-col items-start gap-2 text-sm`}>
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-navy">{serviceName(service.service)}</h2>
            <Badge tone={statusTone(service.status)}>{service.status}</Badge>
          </div>
          <p className="text-navy">Verification: {statusWords(service.state || "unknown")}</p>
          {service.evidenceAt ? (
            <p className="text-xs text-navy/70">Evidence: {formatDateTime(service.evidenceAt, locale)}</p>
          ) : null}
          {service.detail ? <p className="break-words text-xs text-navy/70">{service.detail}</p> : null}
        </article>
      ))}
    </section>
  );
}

function ErrorList({ errors }: { errors: NonNullable<Overview["errors"]> }) {
  return (
    <Panel title="Recent errors">
      {errors.length === 0 ? (
        <p className="text-sm text-navy/70">No errors recorded.</p>
      ) : (
        <DataTable
          caption="Recent errors"
          rows={errors}
          rowKey={(row) => row.id}
          columns={[
            { id: "code", header: "Error", primary: true, cell: (row) => <code className="break-all text-xs font-semibold">{row.errorCode}</code> },
            { id: "service", header: "Service", cell: (row) => serviceName(row.service) },
            { id: "request", header: "Request", cell: (row) => <code className="break-all text-xs">{row.requestId}</code> },
          ]}
        />
      )}
    </Panel>
  );
}

function SimulationPanel() {
  const errorText = useErrorText();
  const action = useAdminAction();
  const [running, setRunning] = useState<string | null>(null);
  const [recorded, setRecorded] = useState(false);

  async function simulate(scenario: string) {
    setRunning(scenario);
    setRecorded(false);
    const answer = await action.run(() =>
      adminFetch<{ ok?: boolean }>("/api/admin/monitoring/test", {
        method: "POST",
        body: { scenario },
        timeoutMs: 60_000,
      }),
    );
    setRunning(null);
    setRecorded(Boolean(answer?.ok));
  }

  return (
    <Panel title="Simulations">
      <div className="flex flex-wrap gap-2">
        {SIMULATIONS.map(([scenario, label]) => (
          <button
            key={scenario}
            type="button"
            disabled={action.pending}
            aria-busy={running === scenario || undefined}
            className={secondaryButton}
            onClick={() => void simulate(scenario)}
          >
            <BusyLabel pending={running === scenario} busyLabel="Running…">
              {label}
            </BusyLabel>
          </button>
        ))}
      </div>
      {action.error ? (
        <Notice tone="bad">Simulation failed. {errorText(action.error)}</Notice>
      ) : recorded ? (
        <Notice tone="good">Simulation recorded. No provider was contacted.</Notice>
      ) : null}
    </Panel>
  );
}

function SectionBody({ section, data }: { section: Section; data: Overview }) {
  const locale = useLocaleTag();
  switch (section) {
    case "overview":
      return (
        <>
          <ServiceCards data={data} />
          <ErrorList errors={data.recentErrors ?? []} />
        </>
      );
    case "database":
      return (
        <>
          <ServiceCards data={data} />
          <p className="max-w-2xl text-sm text-navy/70">
            TradeCatch stores contractor data in Postgres. A database restore overwrites that
            database, so recovery tests belong on a disposable staging database. Rolling back a
            Worker does not undo SQL migrations.
          </p>
        </>
      );
    case "api":
      return (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Tile label="Requests" value={data.requests ?? 0} />
          <Tile label="Successful" value={data.success ?? 0} />
          <Tile label="Client errors" value={data.clientErrors ?? 0} />
          <Tile label="Server errors" value={data.serverErrors ?? 0} />
          <Tile label="Error rate" value={`${Math.round((data.errorRate || 0) * 100)}%`} />
          <Tile
            label="API median / p95 (estimated)"
            value={data?.latency?.p95 ? (
                <>
                  ≈ {data?.p50Ms ?? 0} ms / ≈ {data.p95Ms ?? 0} ms
                  <span className="block text-xs text-navy/60">
                    p95 between {data.latency.p95.lowerMs} and{" "}
                    {data.latency.p95.upperMs ?? "?"} ms · {data.latency.samples} requests
                    {data.latency.avgMs === null ? "" : ` · average ${data.latency.avgMs} ms (measured)`}
                    {data.latency.reliable ? "" : " · too few to rely on"}
                  </span>
                </>
              ) : (
                "No API traffic recorded"
              )}
          />
        </div>
      );
    case "errors":
      return <ErrorList errors={data.errors ?? []} />;
    case "jobs":
      return (
        <div className="grid gap-3 sm:grid-cols-3">
          <Tile label="Pending retries" value={data.jobs?.pending ?? 0} />
          <Tile label="Failed" value={data.jobs?.failed ?? 0} tone={data.jobs?.failed ? "warn" : "neutral"} />
          <Tile label="Dead letter" value={data.jobs?.dead ?? 0} tone={data.jobs?.dead ? "bad" : "neutral"} />
        </div>
      );
    case "ai":
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          <Tile
            label="Receptionist status"
            value={<Badge tone={statusTone(data.ai?.status)}>{data.ai?.status || "unknown"}</Badge>}
          />
          <Tile label="Failed sessions" value={data.failedCalls ?? 0} tone={data.failedCalls ? "warn" : "neutral"} />
        </div>
      );
    case "costs":
      return (
        <Tile
          label="Estimated"
          value={`${((data.costs?.totalEstimatedCents || 0) / 100).toFixed(2)} CAD`}
          note="These figures are estimates, not provider-confirmed charges."
        />
      );
    case "deployments":
      return (
        <Panel title="Deployments">
          {data.deployments?.length ? (
            <DataTable
              caption="Deployments"
              rows={data.deployments}
              rowKey={(row) => row.id}
              columns={[
                { id: "version", header: "Version", primary: true, cell: (row) => <code className="break-all text-xs">{row.version}</code> },
                { id: "environment", header: "Environment", cell: (row) => row.environment },
                { id: "status", header: "Status", cell: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge> },
                { id: "at", header: "Deployed", cell: (row) => formatDateTime(row.deployedAt, locale) },
              ]}
            />
          ) : (
            <p className="text-sm text-navy/70">No deployments recorded.</p>
          )}
          {data.note ? <p className="text-sm text-navy/70">{data.note}</p> : null}
        </Panel>
      );
  }
}

export function MonitoringDesk({ section }: { section: Section }) {
  const pathname = usePathname();
  const loadError = useLoadErrorText();
  const { data, error, loading, refresh, updatedAt } = useAdminData<Overview>(ENDPOINT[section]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="System monitoring"
        intro="Status comes from the latest checks. An optional integration can fail without taking the whole platform offline."
        onRefresh={refresh}
        loading={loading}
        updatedAt={updatedAt}
      />
      <nav aria-label="Monitoring sections" className="flex flex-wrap gap-2 text-sm">
        {LINKS.map((item) => {
          const current = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={`inline-flex min-h-10 items-center rounded-full border px-4 py-2 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/60 ${
                current ? "border-navy bg-navy text-white" : "border-navy/20 bg-white text-navy hover:bg-navy/5"
              }`}
            >
              {item.label}
              <LinkPendingHint />
            </Link>
          );
        })}
      </nav>
      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        onRetry={refresh}
        errorText={loadError(error, "Monitoring data could not be loaded.")}
        loadingLabel="Loading monitoring…"
        skeleton={<SkeletonTiles count={6} />}
      >
        {data ? <SectionBody section={section} data={data} /> : null}
      </DataState>
      {section === "overview" ? <SimulationPanel /> : null}
    </div>
  );
}
