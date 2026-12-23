"use client";

import { useState } from "react";

import { BusyLabel } from "@/components/ui/Spinner";
import { useGuarded } from "@/lib/client/use-single-flight";
import { timedFetch } from "@/lib/client/timed-fetch";
import { useAdminData } from "./console/api";
import {
  Badge,
  DataState,
  Notice,
  PageHeader,
  card,
  inputClass,
  primaryButton,
  secondaryButton,
  statusTone,
  useLoadErrorText,
} from "./console/ui";

type Business = { id: string; name: string; phone: string | null; plan: string; status: string };
type RecoveryRequest = {
  id: string;
  status: "open" | "verified" | "completed" | "rejected";
  accountEmail: string;
  contactEmail: string;
  contactName: string;
  businessName: string;
  phone?: string;
  details: string;
  createdAt: string;
  verificationMethod?: string;
  verificationNotes?: string;
  verifiedAt?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  match: null | {
    userName: string;
    currentEmail: string;
    isAdministrator: boolean;
    businesses: Business[];
  };
};

const METHODS = [
  { value: "phone_callback_number_on_file", label: "Called back the phone number on file" },
  { value: "billing_details_match", label: "Billing details match (card last 4, invoice amounts)" },
  { value: "video_call_photo_id", label: "Video call with photo ID" },
  { value: "signed_contract_details", label: "Details from the signed contract" },
] as const;

const ERRORS: Record<string, string> = {
  wrong_status: "This request was already handled. Refresh the list.",
  no_matching_account: "No account uses that email. Nothing can be changed.",
  protected_account: "Administrator accounts (and your own) cannot be recovered here.",
  weak_evidence: "Describe how you verified the person (at least 20 characters).",
  email_taken: "The new email already belongs to another account.",
  invalid_email: "The contact email is not valid.",
  not_found: "Request not found.",
};

function RequestCard({ request, onDone }: { request: RecoveryRequest; onDone: (notice: string | null) => void }) {
  const [method, setMethod] = useState<string>(METHODS[0].value);
  const [notes, setNotes] = useState("");
  const [rejectNotes, setRejectNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  // Which of the three actions is running ("verify", "complete", "reject"), so only that button shows "…ing".
  const [acting, setActing] = useState<string | null>(null);
  const busy = acting !== null;
  const [message, setMessage] = useState<string | null>(null);

  const act = useGuarded(actHandler);
  async function actHandler(body: Record<string, unknown>) {
    if (busy) return;
    setActing(String(body.action));
    setMessage(null);
    try {
      const res = await timedFetch(`/api/admin/account-recovery/${request.id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; linkSent?: boolean };
      if (res.ok) {
        setNotes("");
        setRejectNotes("");
        setConfirmed(false);
        onDone(
          data.linkSent === false
            ? "The email was changed, but the password link could not be emailed. Ask the customer to use “Forgot your password” with the new address."
            : null,
        );
      } else {
        setMessage(ERRORS[data.error ?? ""] ?? data.error ?? "Could not save.");
      }
    } catch {
      // No answer (offline, dropped, or no reply in time): the server may have processed it.
      setMessage("The server did not answer in time, so this may already have been saved. Refresh the list to check before trying again.");
    } finally {
      setActing(null);
    }
  }

  const open = request.status === "open";
  const verified = request.status === "verified";

  return (
    <li className={`${card} text-sm text-navy`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">
          {request.businessName} · {request.contactName}
        </p>
        <Badge tone={statusTone(request.status)}>{request.status}</Badge>
      </div>
      <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <dt className="text-navy/70">Email on account</dt>
        <dd className="break-all">{request.accountEmail}</dd>
        <dt className="text-navy/70">New contact email</dt>
        <dd className="break-all">{request.contactEmail}</dd>
        <dt className="text-navy/70">Phone given</dt>
        <dd>{request.phone ?? "none"}</dd>
        <dt className="text-navy/70">Received</dt>
        <dd>{new Date(request.createdAt).toLocaleString()}</dd>
        <dt className="text-navy/70">Their message</dt>
        <dd className="whitespace-pre-wrap">{request.details}</dd>
      </dl>

      <div className="mt-3 rounded-lg bg-paper p-4">
        <p className="font-semibold">Our records</p>
        {request.match ? (
          <>
            <p>
              {request.match.userName} · {request.match.currentEmail}
              {request.match.isAdministrator ? " · administrator (cannot be recovered here)" : ""}
            </p>
            <ul className="mt-1 list-disc pl-5">
              {request.match.businesses.map((b) => (
                <li key={b.id}>
                  {b.name} · phone on file {b.phone ?? "none"} · {b.plan} · {b.status}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-navy/70">
              Verify against these records, never against details the requester just gave.
            </p>
          </>
        ) : (
          <p>No account uses this email. Reply to the requester; nothing can be changed.</p>
        )}
      </div>

      {request.verificationMethod ? (
        <p className="mt-2 text-navy/70">
          Verified {request.verifiedAt ? new Date(request.verifiedAt).toLocaleString() : ""} by{" "}
          {request.verificationMethod}: {request.verificationNotes}
        </p>
      ) : null}
      {request.resolutionNotes ? <p className="mt-1 text-navy/70">Notes: {request.resolutionNotes}</p> : null}

      {open && request.match && !request.match.isAdministrator ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className="flex flex-col gap-1">
            How identity was verified
            <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value)}>
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Evidence (what you checked, who you spoke to, when)
            <textarea className={inputClass} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            I personally verified that the requester owns this account.
          </label>
          <button
            type="button"
            disabled={busy || !confirmed || notes.trim().length < 20}
            aria-busy={acting === "verify"}
            className={`${primaryButton} w-fit`}
            onClick={() => void act({ action: "verify", method, notes, confirmed: true })}
          >
            <BusyLabel pending={acting === "verify"} busyLabel="Recording…">
              Record identity verification
            </BusyLabel>
          </button>
        </div>
      ) : null}

      {verified ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            Move this account to {request.contactEmail}, sign out every device and email a password link to the new address.
          </label>
          <button
            type="button"
            disabled={busy || !confirmed}
            aria-busy={acting === "complete"}
            className="inline-flex min-h-10 w-fit items-center rounded-md bg-orange px-4 py-2 font-semibold text-navy hover:bg-orange-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/60 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => void act({ action: "complete", confirmed: true })}
          >
            <BusyLabel pending={acting === "complete"} busyLabel="Changing email…">
              Change account email
            </BusyLabel>
          </button>
        </div>
      ) : null}

      {open || verified ? (
        <div className="mt-3 flex flex-col gap-2 border-t border-navy/10 pt-3">
          <label className="flex flex-col gap-1">
            Reason for closing without changes
            <input className={inputClass} value={rejectNotes} onChange={(e) => setRejectNotes(e.target.value)} />
          </label>
          <button
            type="button"
            disabled={busy || rejectNotes.trim().length < 5}
            aria-busy={acting === "reject"}
            className={`${secondaryButton} w-fit`}
            onClick={() => void act({ action: "reject", notes: rejectNotes })}
          >
            <BusyLabel pending={acting === "reject"} busyLabel="Rejecting…">
              Reject request
            </BusyLabel>
          </button>
        </div>
      ) : null}

      {message ? (
        <p className="mt-2 text-red-700" role="alert">
          {message}
        </p>
      ) : null}
    </li>
  );
}

export function AdminAccountRecovery() {
  const loadError = useLoadErrorText();
  const { data, error, loading, refresh, updatedAt } = useAdminData<{ requests?: RecoveryRequest[] }>(
    "/api/admin/account-recovery",
  );
  const [notice, setNotice] = useState<string | null>(null);
  const requests = data?.requests ?? [];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Account recovery"
        intro="Customers who lost access to the email on their account. Verify the person's identity against our own records (call back the phone number on file, match billing details, or a video call with photo ID) before changing anything. Changing the email signs nobody in: the new address receives a single-use password link, the old address gets a notice, and every step is audited. Business data is never touched."
        onRefresh={refresh}
        loading={loading}
        updatedAt={updatedAt}
      />
      {notice ? <Notice tone="warn">{notice}</Notice> : null}
      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        empty={requests.length === 0}
        emptyText="No recovery requests."
        onRetry={refresh}
        errorText={loadError(error, "Could not load requests.")}
        loadingLabel="Loading recovery requests…"
      >
        <ul className="flex flex-col gap-4">
          {requests.map((request) => (
            <RequestCard
              key={request.id}
              request={request}
              onDone={(message) => {
                setNotice(message);
                refresh();
              }}
            />
          ))}
        </ul>
      </DataState>
    </div>
  );
}
