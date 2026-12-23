"use client";

import { useState } from "react";
import { BusyLabel } from "@/components/ui/Spinner";
import { adminFetch, useAdminAction, useAdminData } from "./console/api";
import {
  Badge,
  DataState,
  Notice,
  PageHeader,
  Panel,
  primaryButton,
  secondaryButton,
  statusTone,
  useErrorText,
  useLoadErrorText,
} from "./console/ui";

type Result = {
  id: string;
  suite: string;
  name: string;
  status: string;
  expected: string;
  actual?: string;
  error?: string;
  durationMs: number;
};
type Run = {
  id: string;
  suite: string;
  status: string;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  version: string;
  createdAt: string;
  results: Result[];
};

const SUITES = [
  "all",
  "ai",
  "phone",
  "e2e",
  "appointments",
  "sms",
  "payments",
  "security",
  "failures",
  "performance",
];
const LABEL: Record<string, string> = { all: "Run all tests", ai: "receptionist" };

export function QaDesk() {
  const errorText = useErrorText();
  const loadError = useLoadErrorText();
  const { data, error, loading, refresh, updatedAt } = useAdminData<{ runs?: Run[] }>("/api/admin/qa");
  const action = useAdminAction();
  const [latest, setLatest] = useState<Run | null>(null);
  const [runningSuite, setRunningSuite] = useState<string | null>(null);

  async function run(suite: string) {
    setRunningSuite(suite);
    const answer = await action.run(() =>
      adminFetch<{ run: Run }>("/api/admin/qa", { method: "POST", body: { suite }, timeoutMs: 60_000 }),
    );
    setRunningSuite(null);
    if (!answer) return;
    setLatest(answer.run);
    refresh();
  }

  const shown = latest ?? data?.runs?.[0];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Test Center"
        intro="Simulated suites use the TradeCatch backend and do not call Twilio, Stripe, Google, or any other external provider. A live phone test stays skipped until an authorized staging run."
        onRefresh={refresh}
        loading={loading}
        updatedAt={updatedAt}
      />
      <Panel title="Run a suite">
        <div className="flex flex-wrap gap-2">
          {SUITES.map((suite) => {
            const running = runningSuite === suite;
            return (
              <button
                key={suite}
                type="button"
                disabled={action.pending}
                aria-busy={running || undefined}
                className={suite === "all" ? primaryButton : secondaryButton}
                onClick={() => void run(suite)}
              >
                <BusyLabel pending={running} busyLabel="Running…">
                  {LABEL[suite] ?? suite}
                </BusyLabel>
              </button>
            );
          })}
        </div>
        {action.error ? (
          <Notice tone="bad">The suite could not run. {errorText(action.error)}</Notice>
        ) : latest ? (
          <Notice tone={latest.failed > 0 ? "warn" : "good"}>
            {latest.passed} passed, {latest.failed} failed, {latest.skipped} skipped.
          </Notice>
        ) : null}
      </Panel>
      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        empty={!shown}
        emptyText="No test run yet."
        onRetry={refresh}
        errorText={loadError(error, "Could not load test history.")}
        loadingLabel="Loading test history…"
      >
        {shown ? (
          <Panel title="Latest run" actions={<Badge tone={statusTone(shown.status)}>{shown.status}</Badge>}>
            <p className="text-sm text-navy/70">
              {shown.version} · {shown.durationMs} ms · {shown.passed} passed · {shown.failed} failed ·{" "}
              {shown.skipped} skipped
            </p>
            <ul className="divide-y divide-navy/10 text-sm">
              {shown.results.map((result) => (
                <li key={result.id} className="flex flex-col gap-1 py-3 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={statusTone(result.status)}>{result.status}</Badge>
                    <p className="font-semibold text-navy">{result.name}</p>
                    <span className="text-xs text-navy/70">{result.durationMs} ms</span>
                  </div>
                  <p className="text-navy/70">Expected: {result.expected}</p>
                  {result.actual ? <p className="text-navy">Actual: {result.actual}</p> : null}
                  {result.error ? <p className="text-red-800">Error: {result.error}</p> : null}
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </DataState>
    </div>
  );
}
