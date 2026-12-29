"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BusyLabel } from "@/components/ui/Spinner";
import { timedFetch } from "@/lib/client/timed-fetch";
import { useGuarded } from "@/lib/client/use-single-flight";
import type { ForwardingCheckView } from "@/product/phone-setup/forwarding-check";

const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-navy/25 bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/5 disabled:opacity-60";
const POLL_MS = 4000;
const KNOWN_ERRORS = new Set([
  "too_many_checks",
  "check_in_progress",
  "not_forwarding",
  "check_first",
  "provider_failed",
]);

/**
 * TradeCatch calls the business number and sees whether the call comes back.
 * Renders nothing while the feature is not switched on for the platform.
 */
export function ForwardingCheck({
  organizationId,
  onPassed,
}: {
  organizationId: string;
  onPassed?: () => void;
}) {
  const t = useTranslations("app.phoneSetup.check");
  const locale = useLocale();
  const url = `/api/businesses/${organizationId}/phone-setup/forwarding-check`;
  const [view, setView] = useState<ForwardingCheckView | null>(null);
  const [busy, setBusy] = useState<"start" | "weekly" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const passed = useRef(onPassed);
  useEffect(() => {
    passed.current = onPassed;
  });

  const pending = view?.latest?.status === "pending";
  // Once on arrival, then every few seconds while a check is in progress.
  useEffect(() => {
    let stopped = false;
    const load = async () => {
      try {
        const res = await timedFetch(url);
        const data = (await res.json()) as { forwardingCheck?: ForwardingCheckView };
        if (stopped || !res.ok || !data.forwardingCheck) return;
        setView(data.forwardingCheck);
        if (pending && data.forwardingCheck.latest?.status === "passed") passed.current?.();
      } catch {
        // The next poll, or a refresh, tries again.
      }
    };
    if (!pending) {
      void load();
      return () => {
        stopped = true;
      };
    }
    const timer = setInterval(() => void load(), POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [url, pending]);

  const act = useGuarded(async (kind: "start" | "weekly", body: Record<string, unknown>) => {
    setBusy(kind);
    setError(null);
    try {
      const res = await timedFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as {
        forwardingCheck?: ForwardingCheckView;
        code?: string;
      } | null;
      if (res.ok && data?.forwardingCheck) setView(data.forwardingCheck);
      else setError(data?.code && KNOWN_ERRORS.has(data.code) ? data.code : "default");
    } catch {
      setError("default");
    } finally {
      setBusy(null);
    }
  });

  if (!view?.available) return null;
  const when = (iso: string) =>
    new Intl.DateTimeFormat(locale === "fr" ? "fr-CA" : "en-CA", {
      dateStyle: "long",
      timeStyle: "short",
    }).format(new Date(iso));
  const { latest, weekly } = view;

  return (
    <div className="flex flex-col gap-3 border-t border-navy/10 pt-5 text-sm text-navy/80">
      <h3 className="font-semibold text-navy">{t("title")}</h3>
      <p>{t("intro")}</p>
      <button
        type="button"
        className={`${BUTTON} self-start`}
        disabled={busy !== null || pending}
        aria-busy={busy === "start" || pending}
        onClick={() => void act("start", { action: "start" })}
      >
        <BusyLabel pending={busy === "start" || pending} busyLabel={t("running")}>
          {t("start")}
        </BusyLabel>
      </button>
      {latest ? (
        <p role="status" className="font-medium text-navy">
          {latest.status === "answered"
            ? t(`result.answered_${latest.mode}`)
            : t(`result.${latest.status}`)}
          {latest.finishedAt ? (
            <span className="block font-normal text-navy/70">{when(latest.finishedAt)}</span>
          ) : null}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-red-700">
          {t(`errors.${error}`)}
        </p>
      ) : null}
      {view.canEnableWeekly || weekly.enabled ? (
        <div>
          <label className="flex min-h-11 items-center gap-3 font-medium text-navy">
            <input
              type="checkbox"
              className="h-5 w-5 accent-navy"
              // Shows the choice while it is being saved; a failed save puts it back.
              checked={busy === "weekly" ? !weekly.enabled : weekly.enabled}
              disabled={busy !== null}
              onChange={(e) =>
                void act("weekly", { action: "set_weekly", enabled: e.target.checked })
              }
            />
            {t("weekly")}
          </label>
          <p>
            {t("weeklyHint")}
            {weekly.nextDueAt ? ` ${t("next", { date: when(weekly.nextDueAt) })}` : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}
