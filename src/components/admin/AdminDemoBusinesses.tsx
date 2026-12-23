"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { PlanId } from "@/product/saas/entitlements";

import { BusyLabel } from "@/components/ui/Spinner";
import { useGuarded } from "@/lib/client/use-single-flight";
import { timedFetch } from "@/lib/client/timed-fetch";
import { useAdminData } from "./console/api";
import {
  Badge,
  DataState,
  Notice,
  card,
  dangerButton,
  inputClass,
  primaryButton,
  secondaryButton,
  statusTone,
  useLoadErrorText,
} from "./console/ui";

type Business = {
  id: string;
  name: string;
  industry: string;
  city: string | null;
  subscriptionPlan: string;
  status: string;
  ownerEmail?: string;
  features: Record<string, boolean>;
};

type FormState = {
  businessName: string;
  industry: string;
  ownerEmail: string;
  ownerName: string;
  phoneNumber: string;
  city: string;
  serviceArea: string;
  language: "en" | "fr";
  timezone: string;
  subscriptionPlan: PlanId;
  accountStatus: "active" | "suspended";
};

const EMPTY_FORM: FormState = {
  businessName: "",
  industry: "plumbing",
  ownerEmail: "",
  ownerName: "",
  phoneNumber: "",
  city: "Montréal",
  serviceArea: "Montréal, Laval",
  language: "fr",
  timezone: "America/Toronto",
  subscriptionPlan: "professional",
  accountStatus: "active",
};

export function AdminDemoBusinesses() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const loadError = useLoadErrorText();
  const list = useAdminData<{ businesses?: Business[] }>("/api/admin/demo-businesses");
  const businesses = list.data?.businesses ?? [];
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  // Which action is running ("create", "seed:<id>", ...). Only that button shows its busy words; the others wait so two changes never overlap.
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const busy = busyKey !== null;
  // The create request's idempotency key, kept after an answer is lost so pressing the button again is the same request (one business), and dropped once the server has answered or the form changed.
  const createKey = useRef<{ key: string; body: string } | null>(null);

  /**
   * Runs one action and always ends it. A request that throws (offline, or no
   * answer within the time limit) is reported as "may already have gone
   * through", not "failed": nothing says whether the server did the work.
   */
  async function perform(key: string, work: () => Promise<void>) {
    setBusyKey(key);
    try {
      await work();
    } catch {
      setMessage(null);
      setError(t("errors.unconfirmed"));
    } finally {
      setBusyKey(null);
    }
  }

  const createBusiness = useGuarded(createBusinessHandler);
  async function createBusinessHandler(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const body = JSON.stringify({
      ...form,
      phoneNumber: form.phoneNumber || undefined,
      accountType: "demo",
    });
    if (!createKey.current || createKey.current.body !== body) {
      createKey.current = {
        key:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `demo-${Date.now()}`,
        body,
      };
    }
    const idempotencyKey = createKey.current.key;

    await perform("create", async () => {
      const res = await timedFetch("/api/admin/demo-businesses", {
        method: "POST",
        timeoutMs: 60_000,
        headers: {
          "content-type": "application/json",
          "idempotency-key": idempotencyKey,
        },
        body,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; business?: Business };
      if (!res.ok) {
        // A refusal is final; a server error may or may not have created it, so its key is kept.
        if (res.status < 500) createKey.current = null;
        setError(json.error || t("errors.create"));
        return;
      }
      createKey.current = null;
      setFormOpen(false);
      setForm(EMPTY_FORM);
      setMessage(t("created"));
      list.refresh();
    });
  }

  const seed = useGuarded(seedHandler);
  async function seedHandler(id: string) {
    setError(null);
    setMessage(null);
    await perform(`seed:${id}`, async () => {
      const res = await timedFetch(`/api/admin/demo-businesses/${id}/seed`, {
        method: "POST",
        timeoutMs: 60_000,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || t("errors.seed"));
        return;
      }
      setMessage(t("seeded"));
    });
  }

  const reset = useGuarded(resetHandler);
  async function resetHandler(id: string) {
    if (!window.confirm(t("confirmReset"))) return;
    setError(null);
    setMessage(null);
    await perform(`reset:${id}`, async () => {
      const res = await timedFetch(`/api/admin/demo-businesses/${id}/reset`, {
        method: "POST",
        timeoutMs: 60_000,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: "RESET_DEMO_ACCOUNT", reseed: true }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || t("errors.reset"));
        return;
      }
      setMessage(t("resetDone"));
    });
  }

  const remove = useGuarded(removeHandler);
  async function removeHandler(id: string) {
    if (!window.confirm(t("confirmDelete"))) return;
    setError(null);
    setMessage(null);
    await perform(`delete:${id}`, async () => {
      const res = await timedFetch(`/api/admin/demo-businesses/${id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || t("errors.delete"));
        return;
      }
      setMessage(t("deleted"));
      list.refresh();
    });
  }

  const openDashboard = useGuarded(openDashboardHandler);
  async function openDashboardHandler(id: string) {
    setError(null);
    await perform(`open:${id}`, async () => {
      const res = await timedFetch("/api/app/switch-organization", {
        method: "POST",
        timeoutMs: 60_000,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId: id }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || t("errors.switch"));
        return;
      }
      window.location.assign(locale === "fr" ? "/fr/app" : "/app");
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-xl font-extrabold text-navy">
            {t("headline")}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-navy/70">{t("intro")}</p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className={primaryButton}
        >
          {formOpen ? t("cancel") : t("createButton")}
        </button>
      </div>

      {error ? (
        <Notice tone="bad">{error}</Notice>
      ) : null}
      {message ? (
        <Notice tone="good">{message}</Notice>
      ) : null}

      {formOpen ? (
        <form
          onSubmit={(e) => void createBusiness(e)}
          aria-busy={busyKey === "create"}
          className={`${card} grid gap-4 md:grid-cols-2`}
        >
          {(
            [
              ["businessName", "text"],
              ["industry", "text"],
              ["ownerEmail", "email"],
              ["ownerName", "text"],
              ["phoneNumber", "tel"],
              ["city", "text"],
              ["serviceArea", "text"],
              ["timezone", "text"],
            ] as const
          ).map(([key, type]) => (
            <label key={key} className="flex flex-col gap-1 text-sm text-navy">
              <span className="font-medium">{t(`fields.${key}`)}</span>
              <input
                required={
                  key === "businessName" ||
                  key === "ownerEmail" ||
                  key === "industry"
                }
                type={type}
                value={form[key]}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, [key]: e.target.value }))
                }
                className={inputClass}
              />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-sm text-navy">
            <span className="font-medium">{t("fields.language")}</span>
            <select
              value={form.language}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  language: e.target.value as "en" | "fr",
                }))
              }
              className={inputClass}
            >
              <option value="fr">Français</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-navy">
            <span className="font-medium">{t("fields.subscriptionPlan")}</span>
            <select
              value={form.subscriptionPlan}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  subscriptionPlan: e.target.value as PlanId,
                }))
              }
              className={inputClass}
            >
              <option value="professional">Professional</option>
              <option value="essential">Essential</option>
              <option value="receptionist">Receptionist Plus (earlier plan)</option>
              <option value="growth">Growth (earlier plan)</option>
              <option value="starter">Starter (earlier plan)</option>
            </select>
          </label>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={busy}
              aria-busy={busyKey === "create"}
              className="min-h-10 rounded-md bg-orange px-4 py-2.5 text-sm font-semibold text-navy hover:bg-orange/90 disabled:opacity-60"
            >
              <BusyLabel pending={busyKey === "create"} busyLabel={t("creating")}>
                {t("submitCreate")}
              </BusyLabel>
            </button>
          </div>
        </form>
      ) : null}

      <DataState
        loading={list.loading}
        error={list.error}
        hasData={Boolean(list.data)}
        empty={businesses.length === 0}
        emptyText={t("empty")}
        onRetry={list.refresh}
        errorText={loadError(list.error, t("errors.load"))}
        loadingLabel={t("loadingList")}
      >
      <ul className="flex flex-col gap-3">
        {businesses.map((biz) => (
          <li
            key={biz.id}
            className={card}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-navy">
                    {biz.name}
                  </h3>
                  <Badge tone="info">{t("demoBadge")}</Badge>
                  <Badge tone={statusTone(biz.status)}>{biz.status}</Badge>
                </div>
                <p className="mt-1 text-sm text-navy/70">
                  {biz.industry}
                  {biz.city ? ` · ${biz.city}` : ""} · {biz.subscriptionPlan}
                </p>
                {biz.ownerEmail ? (
                  <p className="mt-1 break-all text-xs text-navy/70">{biz.ownerEmail}</p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  aria-busy={busyKey === `open:${biz.id}`}
                  onClick={() => void openDashboard(biz.id)}
                  className={primaryButton}
                >
                  <BusyLabel pending={busyKey === `open:${biz.id}`} busyLabel={t("working")}>
                    {t("openDashboard")}
                  </BusyLabel>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-busy={busyKey === `seed:${biz.id}`}
                  onClick={() => void seed(biz.id)}
                  className={secondaryButton}
                >
                  <BusyLabel pending={busyKey === `seed:${biz.id}`} busyLabel={t("working")}>
                    {t("generateData")}
                  </BusyLabel>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-busy={busyKey === `reset:${biz.id}`}
                  onClick={() => void reset(biz.id)}
                  className={secondaryButton}
                >
                  <BusyLabel pending={busyKey === `reset:${biz.id}`} busyLabel={t("working")}>
                    {t("reset")}
                  </BusyLabel>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-busy={busyKey === `delete:${biz.id}`}
                  onClick={() => void remove(biz.id)}
                  className={dangerButton}
                >
                  <BusyLabel pending={busyKey === `delete:${biz.id}`} busyLabel={t("working")}>
                    {t("delete")}
                  </BusyLabel>
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      </DataState>
    </div>
  );
}
