"use client";

import { useState, type FormEvent } from "react";
import { ActionButton } from "@/components/ui/ActionButton";
import { adminFetch, useAdminAction, useAdminData } from "./console/api";
import {
  Badge,
  DataState,
  DataTable,
  Field,
  Notice,
  PageHeader,
  Panel,
  inputClass,
  primaryButton,
  secondaryButton,
  statusTone,
  statusWords,
  useErrorText,
  useLoadErrorText,
  type Column,
} from "./console/ui";

type Pilot = {
  id: string;
  businessName: string;
  pilotStatus: string;
  aiStatus: string;
  phoneStatus: string;
  contactEmail: string;
};
type TestRow = { scenario: string; status: string };
type Report = {
  businessName: string;
  openFeedback: number;
  attributedRevenue: null;
  activity: { incomingCalls: number; leads: number };
};

/** One pilot's live tests and activity, shown under its row. */
function PilotDetail({ id }: { id: string }) {
  const loadError = useLoadErrorText();
  const tests = useAdminData<{ tests?: TestRow[] }>(`/api/admin/pilots/${encodeURIComponent(id)}`);
  const report = useAdminData<{ report?: Report }>(`/api/admin/pilots/${encodeURIComponent(id)}?view=report`);
  const error = tests.error ?? report.error;
  const summary = report.data?.report;
  return (
    <DataState
      loading={tests.loading || report.loading}
      error={error}
      hasData={Boolean(tests.data && report.data)}
      onRetry={() => {
        tests.refresh();
        report.refresh();
      }}
      errorText={loadError(error, "This pilot could not be loaded.")}
      loadingLabel="Loading pilot…"
    >
      <h3 className="font-semibold text-navy">Live testing</h3>
      {tests.data?.tests?.length ? (
        <ul className="flex flex-col gap-2">
          {tests.data.tests.map((test) => (
            <li key={test.scenario} className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(test.status)}>{statusWords(test.status)}</Badge>
              {statusWords(test.scenario)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-navy/70">No live test has been recorded.</p>
      )}
      {summary ? (
        <p className="text-navy/70">
          Calls {summary.activity.incomingCalls} · Leads {summary.activity.leads} · Open feedback{" "}
          {summary.openFeedback} · Revenue {summary.attributedRevenue ?? "not attributed"}
        </p>
      ) : null}
    </DataState>
  );
}

const EMPTY = { organizationId: "", businessName: "", contactEmail: "" };
const FIELDS = [
  { name: "organizationId", label: "Business id" },
  { name: "businessName", label: "Business name" },
  { name: "contactEmail", label: "Contact email" },
] as const;

export function PilotDesk() {
  const errorText = useErrorText();
  const loadError = useLoadErrorText();
  const { data, error, loading, refresh, updatedAt } = useAdminData<{ pilots?: Pilot[] }>("/api/admin/pilots");
  const create = useAdminAction();
  const [form, setForm] = useState(EMPTY);
  const [created, setCreated] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const pilots = data?.pilots ?? [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setCreated(false);
    const answer = await create.run(() =>
      adminFetch("/api/admin/pilots", {
        method: "POST",
        body: { ...form, industry: "plumbing", contactName: form.businessName, accountType: "live" },
      }),
    );
    if (answer) setCreated(true);
    refresh();
  }

  const columns: Column<Pilot>[] = [
    { id: "business", header: "Business", primary: true, cell: (row) => <span className="font-semibold">{row.businessName}</span> },
    { id: "contact", header: "Contact", cell: (row) => <span className="break-all">{row.contactEmail}</span> },
    { id: "status", header: "Pilot", cell: (row) => <Badge tone={statusTone(row.pilotStatus)}>{statusWords(row.pilotStatus)}</Badge> },
    { id: "phone", header: "Phone", cell: (row) => <Badge tone={statusTone(row.phoneStatus)}>{statusWords(row.phoneStatus)}</Badge> },
    { id: "receptionist", header: "Receptionist", cell: (row) => <Badge tone={statusTone(row.aiStatus)}>{statusWords(row.aiStatus)}</Badge> },
    {
      id: "open",
      header: "Details",
      cell: (row) => (
        <button
          type="button"
          className={secondaryButton}
          aria-expanded={selected === row.id}
          onClick={() => setSelected((current) => (current === row.id ? null : row.id))}
        >
          {selected === row.id ? "Hide" : "Open"}
        </button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Pilot customers"
        intro="Start with one live business. Demo accounts cannot be activated, and the report does not invent revenue."
        onRefresh={refresh}
        loading={loading}
        updatedAt={updatedAt}
      />
      <Panel title="Add a pilot">
        <form className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => void submit(event)}>
          {FIELDS.map(({ name, label }) => (
            <Field key={name} label={label} htmlFor={`pilot-${name}`}>
              <input
                id={`pilot-${name}`}
                className={inputClass}
                value={form[name]}
                disabled={create.pending}
                onChange={(event) => {
                  setForm({ ...form, [name]: event.target.value });
                  setCreated(false);
                }}
              />
            </Field>
          ))}
          <ActionButton
            type="submit"
            pending={create.pending}
            busyLabel="Creating…"
            success={created}
            successLabel="Created"
            className={primaryButton}
          >
            Create pilot
          </ActionButton>
        </form>
        {create.error ? (
          <Notice tone="bad">
            {/* A refusal carries the server's own reason; anything else gets the shared wording. */}
            {[400, 404, 409].includes(create.error.status) ? create.error.message : errorText(create.error)}
          </Notice>
        ) : created ? (
          <Notice tone="good">Pilot created. Live tests stay pending until you record an authorized call.</Notice>
        ) : null}
      </Panel>
      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        empty={pilots.length === 0}
        emptyText="No pilot customers yet."
        onRetry={refresh}
        errorText={loadError(error, "Pilot customers could not be loaded.")}
        loadingLabel="Loading pilot customers…"
      >
        <DataTable
          columns={columns}
          rows={pilots}
          rowKey={(row) => row.id}
          caption="Pilot customers"
          expanded={(row) => (selected === row.id ? <PilotDetail id={row.id} /> : null)}
        />
      </DataState>
    </div>
  );
}
