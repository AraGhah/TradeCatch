"use client";

import { useState } from "react";
import { ActionButton } from "@/components/ui/ActionButton";
import { BusyLabel } from "@/components/ui/Spinner";
import { useAttemptKey } from "@/lib/client/attempt-key";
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

type Ticket = {
  id: string;
  organizationId: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  assignedTo?: string;
};
type Detail = {
  ticket: Ticket & { description: string };
  messages: {
    id: string;
    body: string;
    internal: boolean;
    authorRole: string;
  }[];
  relatedLogs: { id: string; service: string; errorCode: string }[];
};

const STATUSES = [
  "investigating",
  "waiting_for_customer",
  "in_progress",
  "resolved",
  "closed",
] as const;

/** One ticket: its thread, status changes, replies to the contractor and private notes. */
function TicketPanel({ id, onChanged }: { id: string; onChanged: () => void }) {
  const errorText = useErrorText();
  const loadError = useLoadErrorText();
  const url = `/api/admin/support/tickets/${encodeURIComponent(id)}`;
  const { data: detail, error, loading, refresh } = useAdminData<Detail>(url);
  const action = useAdminAction();
  const attempt = useAttemptKey();
  // Which button is running ("reply", "note", "status:closed"), so only that one shows it.
  const [acting, setActing] = useState<string | null>(null);
  const [done, setDone] = useState<"reply" | "note" | "status" | null>(null);
  const [text, setText] = useState({ reply: "", note: "" });

  async function change(key: string, work: () => Promise<unknown>) {
    setActing(key);
    setDone(null);
    const answer = await action.run(work);
    setActing(null);
    if (answer === undefined) return false;
    refresh();
    onChanged();
    return true;
  }

  async function setStatus(status: string) {
    const saved = await change(`status:${status}`, () =>
      adminFetch(url, { method: "PATCH", body: { status, assignedTo: "founder" } }),
    );
    if (saved) setDone("status");
  }

  async function send(kind: "reply" | "note") {
    const internal = kind === "note";
    const body = text[kind];
    const sent = await change(kind, () =>
      adminFetch(`${url}/messages`, {
        method: "POST",
        body: { body, internal, idempotencyKey: attempt.for(`${id}:${internal}:${body}`) },
      }),
    );
    if (!sent) return;
    attempt.done();
    setText((current) => ({ ...current, [kind]: "" }));
    setDone(kind);
  }

  const boxes = [
    { kind: "reply", label: "Reply to the contractor", button: "Send reply", busy: "Sending…", ok: "Sent", style: primaryButton },
    { kind: "note", label: "Internal note", button: "Save internal note", busy: "Saving…", ok: "Saved", style: secondaryButton },
  ] as const;

  return (
    <DataState
      loading={loading}
      error={error}
      hasData={Boolean(detail)}
      onRetry={refresh}
      errorText={loadError(error, "This ticket could not be loaded.")}
      loadingLabel="Opening ticket…"
    >
      {detail ? (
        <div className="flex flex-col gap-4 font-normal">
          <p className="whitespace-pre-wrap break-words text-navy">{detail.ticket.description}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Ticket status">
            {STATUSES.map((status) => {
              const running = acting === `status:${status}`;
              return (
                <button
                  key={status}
                  type="button"
                  disabled={action.pending}
                  aria-busy={running || undefined}
                  aria-pressed={detail.ticket.status === status}
                  className={detail.ticket.status === status ? primaryButton : secondaryButton}
                  onClick={() => void setStatus(status)}
                >
                  <BusyLabel pending={running} busyLabel="Updating…">
                    {statusWords(status)}
                  </BusyLabel>
                </button>
              );
            })}
          </div>
          {detail.messages.length ? (
            <ul className="flex flex-col gap-2">
              {detail.messages.map((item) => (
                <li
                  key={item.id}
                  className={`rounded-lg border px-4 py-3 ${item.internal ? "border-amber-300 bg-amber-50" : "border-navy/10 bg-white"}`}
                >
                  <p className="text-xs font-semibold text-navy/70">{item.internal ? "Internal" : item.authorRole}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-navy">{item.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-navy/70">No replies yet.</p>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {boxes.map(({ kind, label, button, busy, ok, style }) => (
              <div key={kind} className="flex flex-col items-stretch gap-2">
                <Field label={label} htmlFor={`ticket-${kind}`}>
                  <textarea
                    id={`ticket-${kind}`}
                    className={`${inputClass} min-h-24`}
                    value={text[kind]}
                    disabled={action.pending}
                    onChange={(event) => {
                      setText({ ...text, [kind]: event.target.value });
                      setDone(null);
                    }}
                  />
                </Field>
                <ActionButton
                  pending={acting === kind}
                  busyLabel={busy}
                  success={done === kind}
                  successLabel={ok}
                  disabled={action.pending || !text[kind].trim()}
                  className={`${style} w-fit`}
                  onClick={() => void send(kind)}
                >
                  {button}
                </ActionButton>
              </div>
            ))}
          </div>
          {action.error ? (
            <Notice tone="bad">{errorText(action.error)}</Notice>
          ) : done ? (
            <Notice tone="good">{{ reply: "Sent.", note: "Note saved.", status: "Updated." }[done]}</Notice>
          ) : null}
          <p className="break-words text-xs text-navy/70">
            Related logs:{" "}
            {detail.relatedLogs.map((row) => `${row.service}:${row.errorCode}`).join(", ") || "none"}
          </p>
        </div>
      ) : null}
    </DataState>
  );
}

export function AdminSupportDesk() {
  const loadError = useLoadErrorText();
  const { data, error, loading, refresh, updatedAt } = useAdminData<{ tickets?: Ticket[] }>("/api/admin/support/tickets");
  const [openId, setOpenId] = useState<string | null>(null);
  const tickets = data?.tickets ?? [];

  const columns: Column<Ticket>[] = [
    { id: "subject", header: "Subject", primary: true, cell: (row) => <span className="break-words font-semibold">{row.subject}</span> },
    { id: "business", header: "Business", cell: (row) => <span className="break-all">{row.organizationId}</span> },
    { id: "priority", header: "Priority", cell: (row) => <Badge tone={statusTone(row.priority)}>{row.priority}</Badge> },
    { id: "status", header: "Status", cell: (row) => <Badge tone={statusTone(row.status)}>{statusWords(row.status)}</Badge> },
    {
      id: "open",
      header: "Details",
      cell: (row) => (
        <button
          type="button"
          className={secondaryButton}
          aria-expanded={openId === row.id}
          onClick={() => setOpenId((current) => (current === row.id ? null : row.id))}
        >
          {openId === row.id ? "Hide" : "Open"}
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Customer support"
        intro="Review contractor tickets, reply, and keep investigation notes private. Related logs show error codes only."
        onRefresh={refresh}
        loading={loading}
        updatedAt={updatedAt}
      />
      <Panel title="Tickets">
        <DataState
          loading={loading}
          error={error}
          hasData={Boolean(data)}
          empty={tickets.length === 0}
          emptyText="No support tickets."
          onRetry={refresh}
          errorText={loadError(error, "Support tickets could not be loaded.")}
          loadingLabel="Loading tickets…"
        >
          <DataTable
            columns={columns}
            rows={tickets}
            rowKey={(row) => row.id}
            caption="Support tickets"
            expanded={(row) => (openId === row.id ? <TicketPanel id={row.id} onChanged={refresh} /> : null)}
          />
        </DataState>
      </Panel>
    </>
  );
}
