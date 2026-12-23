"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type {
  InstallationDomain,
  InstallationAudit,
} from "@/product/installations/model";
import {
  installationSnapshot,
  installationReceipt,
} from "@/product/installations/model";

import { BusyLabel } from "@/components/ui/Spinner";
import { useGuarded } from "@/lib/client/use-single-flight";
import { timedFetch } from "@/lib/client/timed-fetch";
import { LoadingRegion, SkeletonRows } from "@/components/ui/Skeleton";
import { adminFetch } from "./console/api";
import {
  Badge,
  Notice,
  PageHeader,
  Panel,
  card,
  formatDateTime,
  inputClass,
  primaryButton,
  secondaryButton,
  statusTone,
  useLocaleTag,
} from "./console/ui";

const copy = {
  en: {
    title: "Installation approvals",
    notice:
      "Enforcement ships OFF. Do not enable it until existing installations and exact preview domains are inventoried and approved. Approving a record does not enable enforcement.",
    load: "Loading approvals…",
    error: "Installation registry could not be loaded.",
    retry: "Retry",
    refresh: "Refresh",
    refreshing: "Refreshing…",
    saving: "Saving…",
    empty: "No domains registered.",
    label: "Installation name",
    origin: "Exact origin",
    existing: "Existing installation ID (blank for a new installation)",
    reason: "Reason / inventory evidence",
    save: "Register pending domain",
    saved: "Change saved.",
    failed:
      "Change failed. No approval was confirmed. Refresh before retrying.",
    credential:
      "Save this installation credential securely now. It is shown once; never put it in client code or version control.",
    clear: "Clear credential",
    approve: "Approve",
    reject: "Reject",
    revoke: "Revoke",
    audit: "Recent approval audit",
    mode: "Enforcement configuration",
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    revoked: "Revoked",
  },
  fr: {
    title: "Approbation des installations",
    notice:
      "Le contrôle est livré DÉSACTIVÉ. Ne l’activez pas avant d’avoir inventorié et approuvé les installations existantes et chaque domaine d’aperçu exact. Une approbation n’active pas le contrôle.",
    load: "Chargement des approbations…",
    error: "Le registre des installations n’a pas pu être chargé.",
    retry: "Réessayer",
    refresh: "Actualiser",
    refreshing: "Actualisation…",
    saving: "Enregistrement…",
    empty: "Aucun domaine enregistré.",
    label: "Nom de l’installation",
    origin: "Origine exacte",
    existing:
      "ID d’installation existante (vide pour une nouvelle installation)",
    reason: "Motif / preuve d’inventaire",
    save: "Enregistrer un domaine en attente",
    saved: "Changement enregistré.",
    failed:
      "Échec du changement. Aucune approbation confirmée. Actualisez avant de réessayer.",
    credential:
      "Conservez ce secret d’installation en lieu sûr maintenant. Il ne sera affiché qu’une fois; jamais dans le code client ou le dépôt.",
    clear: "Effacer le secret",
    approve: "Approuver",
    reject: "Refuser",
    revoke: "Révoquer",
    audit: "Journal récent des décisions",
    mode: "Configuration du contrôle",
    pending: "En attente",
    approved: "Approuvé",
    rejected: "Refusé",
    revoked: "Révoqué",
  },
};

/** Names the change a command makes, e.g. "decide:<domain>:approved", so its own button can show it is running. */
function changeKey(command: Record<string, unknown>): string {
  return [
    command.action,
    command.domainId,
    command.status,
    command.installationId,
  ]
    .filter((part) => typeof part === "string" && part)
    .join(":");
}

export function InstallationApprovals() {
  const locale = useLocaleTag();
  const t = copy[locale];
  const [data, setData] = useState<{
    domains: InstallationDomain[];
    audit: InstallationAudit[];
    enforcement: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  // Which change is running, so only that button shows "Saving…"; the rest wait.
  const [acting, setActing] = useState<string | null>(null);
  const busy = acting !== null;
  const [error, setError] = useState(false);
  const [message, setMessage] = useState("");
  const [credential, setCredential] = useState<{
    installationId: string;
    credential: string;
  } | null>(null);
  const [reason, setReason] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setData(
        installationSnapshot.parse(
          await adminFetch("/api/admin/installations"),
        ),
      );
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    // Initial authenticated client fetch; event-driven retries share this loader.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  const change = useGuarded(changeHandler);
  async function changeHandler(command: Record<string, unknown>) {
    setActing(changeKey(command));
    setMessage("");
    try {
      const response = await timedFetch("/api/admin/installations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...command, reason }),
      });
      if (!response.ok) throw new Error();
      const body = installationReceipt.parse(await response.json());
      if (typeof body.credential === "string")
        setCredential({
          installationId: body.installationId,
          credential: body.credential,
        });
      setMessage(t.saved);
      await load();
    } catch {
      setMessage(t.failed);
    } finally {
      setActing(null);
    }
  }
  function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const installationId = String(fields.get("installationId") || "").trim();
    void change(
      installationId
        ? { action: "add_domain", installationId, origin: fields.get("origin") }
        : {
            action: "register",
            label: fields.get("label"),
            origin: fields.get("origin"),
          },
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={t.title}
        onRefresh={() => void load()}
        loading={loading || busy}
      />
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        {t.notice}
      </p>
      {loading && !data ? (
        <LoadingRegion label={t.load}>
          <SkeletonRows rows={4} columns={3} />
        </LoadingRegion>
      ) : null}
      {error && (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-5 py-5 text-sm text-red-900"
        >
          <p>{t.error}</p>
          <button
            type="button"
            className={secondaryButton}
            disabled={loading || busy}
            onClick={() => void load()}
          >
            {t.retry}
          </button>
        </div>
      )}
      {data && (
        <p className="text-sm text-navy">
          {t.mode}: <code>{data.enforcement}</code>
        </p>
      )}
      <form
        onSubmit={register}
        className={`${card} grid gap-4 text-sm font-medium text-navy md:grid-cols-2`}
      >
        <label className="flex flex-col gap-1">
          {t.label}
          <input name="label" maxLength={100} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          {t.existing}
          <input name="installationId" maxLength={36} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          {t.origin}
          <input
            required
            name="origin"
            type="url"
            maxLength={300}
            placeholder="https://example.com"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          {t.reason}
          <textarea
            required
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={inputClass}
          />
        </label>
        <button
          className={`${primaryButton} w-fit md:col-span-2`}
          disabled={
            busy ||
            !data ||
            error ||
            credential !== null ||
            reason.trim().length < 5
          }
          type="submit"
          aria-busy={acting !== null && /^(register|add_domain)/.test(acting)}
        >
          <BusyLabel
            pending={acting !== null && /^(register|add_domain)/.test(acting)}
            busyLabel={t.saving}
          >
            {t.save}
          </BusyLabel>
        </button>
      </form>
      {message && (
        <Notice tone={message === t.failed ? "bad" : "good"}>{message}</Notice>
      )}
      {credential && (
        <aside
          className={`${card} flex flex-col items-start gap-3 border-navy/40 text-sm text-navy`}
          role="status"
        >
          <p>{t.credential}</p>
          <p>
            <code>{credential.installationId}</code>
          </p>
          <code className="break-all">{credential.credential}</code>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => setCredential(null)}
          >
            {t.clear}
          </button>
        </aside>
      )}
      {data && data.domains.length === 0 && (
        <p className="rounded-xl border border-dashed border-navy/20 bg-white px-5 py-10 text-center text-sm text-navy/70">
          {t.empty}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {data?.domains.map((domain) => (
          <li
            key={domain.id}
            data-domain-id={domain.id}
            className={`${card} flex flex-col gap-3 text-sm text-navy`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{domain.label}</p>
              <Badge
                tone={
                  domain.status === "revoked"
                    ? "bad"
                    : statusTone(domain.status)
                }
              >
                {t[domain.status]}
              </Badge>
            </div>
            <p>
              <code className="break-all">{domain.origin}</code>
            </p>
            <p className="text-xs text-navy/70">
              <code className="break-all">{domain.installationId}</code>
            </p>
            <div className="flex flex-wrap gap-2">
              {(["approved", "rejected", "revoked"] as const)
                .filter(
                  (status) =>
                    status !== domain.status &&
                    (status !== "rejected" || domain.status === "pending") &&
                    (status !== "revoked" || domain.status === "approved"),
                )
                .map((status) => (
                  <button
                    key={status}
                    className={secondaryButton}
                    type="button"
                    disabled={
                      busy || loading || error || reason.trim().length < 5
                    }
                    onClick={() =>
                      void change({
                        action: "decide",
                        domainId: domain.id,
                        status,
                        revision: domain.revision,
                      })
                    }
                  >
                    <BusyLabel
                      pending={acting === `decide:${domain.id}:${status}`}
                      busyLabel={t.saving}
                    >
                      {status === "approved"
                        ? t.approve
                        : status === "rejected"
                          ? t.reject
                          : t.revoke}
                    </BusyLabel>
                  </button>
                ))}
              <button
                type="button"
                className={secondaryButton}
                disabled={busy || loading || error || reason.trim().length < 5}
                onClick={() =>
                  void change({
                    action: "revoke_installation",
                    installationId: domain.installationId,
                  })
                }
              >
                <BusyLabel
                  pending={
                    acting === `revoke_installation:${domain.installationId}`
                  }
                  busyLabel={t.saving}
                >
                  {t === copy.fr
                    ? "Révoquer tous les domaines de cette installation"
                    : "Revoke all domains of this installation"}
                </BusyLabel>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {data?.audit.length ? (
        <Panel title={t.audit}>
          <ul className="divide-y divide-navy/10 text-sm text-navy">
            {data.audit.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-1 break-words py-3 first:pt-0 last:pb-0"
              >
                <span className="text-xs text-navy/70">
                  {formatDateTime(row.createdAt, locale)} · {row.actor} ·{" "}
                  {row.domainId}
                </span>
                <span>
                  {row.fromStatus ?? "—"} → {row.toStatus}: {row.reason}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
